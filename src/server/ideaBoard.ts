// «De una idea a un panel», pensado para alguien que empieza un canal faceless:
//  1. Claude convierte la idea en búsquedas + palabras clave del nicho + temas a excluir.
//  2. Las búsquedas pasan por el Niche Finder (quedan en tu historial) → canales candidatos.
//  3. Filtro de relevancia: de cada candidato leemos su descripción y sus últimos títulos (RSS, gratis)
//     y Claude puntúa el encaje con la idea (0-10) y si parece faceless. Solo entran los que encajan.
//  4. Se analizan los elegidos y sus outliers en el formato pedido.
//  5. Claude estudia las miniaturas reales de los outliers → fórmulas de miniatura, ideas y plan para empezar.
//  6. Panel en mapa: referente en el centro, competidores alrededor, sus outliers hacia fuera,
//     fórmulas a la izquierda, ideas a la derecha y ficha del nicho + plan arriba.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BoardEdge, BoardNode, ChannelAnalysis, NicheChannel, NicheFormat, NicheMetrics, NicheVideo, ScoredVideo } from '@/lib/types';
import { num } from '@/lib/format';
import { truncate } from '@/lib/text';
import { analyzeCompetition, median } from './analysis';
import { askClaude, parseJsonReply } from './claude';
import { createBoard, getChannelRows, saveBoard, upsertChannels } from './repo';
import { cardFromAnalysis, channelAnalysis, nicheSearch } from './services';
import { uid } from './store';
import { sides } from '@/lib/boardLayout';
import { getChannels, rssLatest, searchChannelIds } from './youtube';

export type IdeaFormat = 'long' | 'shorts' | 'both';

export interface IdeaRequest {
  idea: string;
  format: IdeaFormat;
  language?: string;
  region?: string;
  competitors?: number; // 4-10
  searches?: number; // 1-3 búsquedas
  keywords?: string; // opcional: búsquedas propias separadas por comas
  projectId?: string; // panel dentro de un proyecto
}

export interface IdeaJob {
  id: string;
  status: 'running' | 'done' | 'error';
  step: number;
  steps: string[];
  detail?: string;
  boardId?: string;
  error?: string;
  startedAt: string;
}

const STEPS = [
  'Entendiendo tu idea',
  'Buscando el nicho en YouTube (Niche Finder)',
  'Filtrando competidores que de verdad encajan',
  'Analizando competidores y sus outliers',
  'Claude estudia miniaturas y prepara ideas y plan',
  'Montando el panel',
];

const g = globalThis as unknown as { __nfIdeaJobs?: Map<string, IdeaJob> };
const jobs = (g.__nfIdeaJobs ??= new Map());

export function getJob(id: string) {
  return jobs.get(id);
}

export function startIdeaBoard(req: IdeaRequest): IdeaJob {
  const job: IdeaJob = { id: uid(), status: 'running', step: 0, steps: STEPS, startedAt: new Date().toISOString() };
  jobs.set(job.id, job);
  run(job, req).catch((e) => {
    console.error('[idea]', e);
    job.status = 'error';
    job.error = e instanceof Error ? e.message : String(e);
  });
  return job;
}

const inFormat = (f: IdeaFormat) => (v: { isShort: boolean }) => (f === 'both' ? true : f === 'shorts' ? v.isShort : !v.isShort);
const fmtLabel = (f: IdeaFormat) => (f === 'shorts' ? 'Shorts' : f === 'long' ? 'vídeos largos' : 'vídeos largos y Shorts');

interface Plan {
  nombre: string;
  idioma?: string;
  queries: string[];
  palabrasClave?: string[];
  excluir?: string[];
}

interface Verdict {
  id: string;
  encaje: number; // 0-10
  faceless: boolean | null;
  motivo: string;
}

interface Creative {
  resumen: string;
  formulas: { nombre: string; descripcion: string; elementos: string[]; texto?: string; colores?: string; ejemplos: string[] }[];
  ideas: { titulo: string; angulo: string; miniatura: string; formula?: string; basadoEn?: string[] }[];
  patronesTitulo?: string[];
  plan?: { formato?: string; duracion?: string; frecuencia?: string; herramientas?: string[]; primerosPasos?: string[]; evitar?: string[] };
}

async function run(job: IdeaJob, req: IdeaRequest) {
  const searches = Math.min(3, Math.max(1, req.searches ?? 2));
  const nComp = Math.min(10, Math.max(3, req.competitors ?? 6));
  const set = (step: number, detail?: string) => {
    job.step = step;
    job.detail = detail;
  };

  // ---------- 1) Idea → búsquedas, palabras clave y exclusiones
  set(0, 'Claude traduce tu idea a búsquedas de YouTube');
  const r1 = await askClaude(
    `Idea de canal de YouTube (probablemente faceless):\n"""${req.idea}"""\nFormato: ${fmtLabel(req.format)}.${req.keywords?.trim() ? `\nEl usuario quiere usar estas búsquedas: ${req.keywords}` : ''}

Devuelve SOLO un JSON:
{
  "nombre": "nombre corto para el panel (máx. 5 palabras)",
  "idioma": "código ISO del idioma del público (es, en…)",
  "queries": [${searches} búsquedas de YouTube de 2-4 palabras, en ese idioma, que devuelvan vídeos MUY parecidos a lo que haría este canal (específicas, no genéricas)],
  "palabrasClave": ["8-12 palabras o expresiones que aparecen en títulos de vídeos de este nicho"],
  "excluir": ["tipos de canal o temas que NO son competencia aunque compartan palabras (p. ej. noticias, música, política actual…)"]
}`,
    { system: 'Eres experto en investigación de nichos de YouTube faceless. Respondes solo con JSON válido.', timeoutMs: 120_000 },
  );
  const plan = parseJsonReply<Plan>(r1.text);
  const own = req.keywords?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  plan.queries = (own.length ? own : plan.queries ?? []).filter(Boolean).slice(0, 3);
  if (!plan.queries.length) plan.queries = [truncate(req.idea, 60)];
  const language = req.language ?? plan.idioma?.slice(0, 2) ?? '';

  // ---------- 2) Niche Finder por detrás
  const format: NicheFormat = req.format === 'both' ? 'all' : req.format === 'shorts' ? 'shorts' : 'long';
  const chanMap = new Map<string, NicheChannel>();
  const queryHits = new Map<string, Set<string>>(); // canal → búsquedas en las que aparece
  const sampleTitles = new Map<string, string[]>();
  const viral = new Map<string, NicheVideo>();
  let mainMetrics: NicheMetrics | undefined;
  const mainQuery = plan.queries[0];
  for (const [i, q] of plan.queries.entries()) {
    set(1, `«${q}» (${i + 1}/${plan.queries.length})`);
    const r = await nicheSearch({ q, publishedWithin: 365, format, order: 'relevance', language, region: req.region ?? '', pages: 1 });
    if (!mainMetrics) mainMetrics = r.metrics;
    for (const c of r.channels) {
      const e = chanMap.get(c.id);
      if (e) {
        e.appearances += c.appearances;
        e.resultViews += c.resultViews;
        e.bestRatio = Math.max(e.bestRatio, c.bestRatio);
      } else chanMap.set(c.id, { ...c });
      if (!queryHits.has(c.id)) queryHits.set(c.id, new Set());
      queryHits.get(c.id)!.add(q);
    }
    for (const v of r.videos) {
      if (!sampleTitles.has(v.channelId)) sampleTitles.set(v.channelId, []);
      sampleTitles.get(v.channelId)!.push(v.title);
      if (v.ratio >= 3 && v.channelSubs < 250_000) viral.set(v.id, v);
    }
  }
  if (!chanMap.size) throw new Error('Las búsquedas no devolvieron canales. Prueba a describir la idea con otras palabras o a poner tus propias búsquedas.');

  // ---------- 3) Filtro de relevancia
  set(2, 'Leyendo descripción y últimos títulos de cada candidato');
  const pre = [...chanMap.values()]
    .filter((c) => c.videoCount >= 4 && c.videoCount < 15_000) // fuera canales vacíos y grandes medios
    .map((c) => ({ c, rank: (queryHits.get(c.id)?.size ?? 1) * 4 + c.appearances * 2 + Math.log10(c.resultViews + 1) + Math.min(3, Math.log2(c.bestRatio + 1)) }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 20)
    .map((x) => x.c);
  const verdicts = new Map<string, Verdict>();
  /** Claude revisa cada candidato (descripción + últimos títulos por RSS, sin cuota) y puntúa su encaje. */
  const judge = async (cands: NicheChannel[]) => {
    if (!cands.length) return;
    const rows = new Map((await getChannelRows(cands.map((c) => c.id))).map((r) => [r.id, r]));
    const recent = new Map<string, string[]>();
    await Promise.all(
      cands.map(async (c) => {
        const rss = await rssLatest(c.id);
        recent.set(c.id, (rss ?? []).map((x) => x.title).slice(0, 12));
      }),
    );
    set(2, `Claude revisa ${cands.length} candidatos con tu idea delante`);
    const r2 = await askClaude(
      `Idea del usuario:\n"""${req.idea}"""\nFormato: ${fmtLabel(req.format)}. Idioma del público: ${language || 'el de la idea'}.
Palabras clave del nicho: ${(plan.palabrasClave ?? []).join(', ')}
NO son competencia: ${(plan.excluir ?? []).join(', ')}

Candidatos:
${cands
  .map((c) => {
    const row = rows.get(c.id);
    return `### ${c.id} · ${c.title} · ${num(c.subscribers)} subs · ${c.videoCount} vídeos${row?.country ? ` · ${row.country}` : ''}
Descripción: ${truncate((row?.description ?? '').replace(/\s+/g, ' '), 220) || '(sin descripción)'}
${sampleTitles.get(c.id)?.length ? `Vídeos que salieron en la búsqueda: ${sampleTitles.get(c.id)!.slice(0, 3).join(' | ')}\n` : ''}Últimos títulos del canal: ${(recent.get(c.id) ?? []).join(' | ') || '(no disponibles)'}`;
  })
  .join('\n\n')}

Para cada candidato decide si es COMPETENCIA DIRECTA de la idea: mismo tema principal de forma habitual (no un vídeo suelto), mismo idioma del público y un formato comparable. Un canal de noticias, de política, de música o de otro tema que solo coincide en un vídeo NO encaja.
Devuelve SOLO un JSON: {"candidatos": [{"id": "UC…", "encaje": 0-10, "faceless": true/false/null (si por títulos y descripción parece que el creador no sale en cámara), "motivo": "máx. 15 palabras"}]}`,
      { system: 'Eres un analista de competencia de YouTube muy estricto. Respondes solo con JSON válido.', timeoutMs: 180_000 },
    );
    for (const v of parseJsonReply<{ candidatos: Verdict[] }>(r2.text).candidatos ?? []) verdicts.set(v.id, v);
  };
  await judge(pre);
  const fit = (id: string) => verdicts.get(id)?.encaje ?? 0;
  const pool = [...pre];
  const pick = () =>
    pool
      // Encaja con la idea y es un referente útil: al menos 1.000 subs, o un vídeo que multiplicó sus subs
      .filter((c) => fit(c.id) >= 6 && (c.subscribers >= 1000 || c.bestRatio >= 5))
      .sort((a, b) => (fit(b.id) - fit(a.id)) * 10 + Math.log10(b.resultViews + 1) - Math.log10(a.resultViews + 1))
      .slice(0, nComp + 1);
  let chosen = pick();

  // Si el filtro deja pocos, buscamos CANALES del nicho (no vídeos) y los pasamos por el mismo filtro
  if (chosen.length < nComp + 1) {
    set(2, `Solo ${chosen.length} encajan: buscando más canales del nicho`);
    const extraIds = new Set<string>();
    for (const id of await searchChannelIds(plan.queries[0], { relevanceLanguage: language || undefined, regionCode: req.region || undefined }))
      if (!verdicts.has(id)) extraIds.add(id);
    const extra = (await getChannels([...extraIds])).filter((c) => c.videoCount >= 4 && c.videoCount < 15_000).slice(0, 20);
    await upsertChannels(extra);
    const asNiche: NicheChannel[] = extra.map((c) => ({
      id: c.id,
      title: c.title,
      thumbnail: c.thumbnail,
      subscribers: c.subscribers,
      views: c.views,
      videoCount: c.videoCount,
      publishedAt: c.publishedAt,
      ageDays: (Date.now() - +new Date(c.publishedAt)) / 86400_000,
      appearances: 0,
      resultViews: 0,
      bestRatio: 0,
      avgViewsPerVideo: c.videoCount ? c.views / c.videoCount : 0,
    }));
    await judge(asNiche);
    pool.push(...asNiche);
    chosen = pick();
  }
  if (chosen.length < 2) throw new Error('No encontré suficientes canales que encajen de verdad con tu idea. Prueba a describirla con más detalle o a poner tus propias búsquedas.');

  // ---------- 4) Analizar elegidos
  const comps: ChannelAnalysis[] = [];
  for (const [i, c] of chosen.entries()) {
    set(3, `${c.title} (${i + 1}/${chosen.length})`);
    try {
      comps.push(await channelAnalysis(c.id, { limit: 200 }));
    } catch (e) {
      console.error('[idea] canal', c.id, (e as Error).message);
    }
  }
  if (!comps.length) throw new Error('No se pudo analizar ningún competidor.');
  // Referente: el más grande entre los que mejor encajan
  const bestFit = Math.max(...comps.map((a) => fit(a.channel.id)));
  const reference = [...comps].filter((a) => fit(a.channel.id) >= Math.min(7, bestFit)).sort((a, b) => b.channel.subscribers - a.channel.subscribers)[0];
  const others = comps.filter((a) => a !== reference);

  const ok = inFormat(req.format);
  const outliersOf = (a: ChannelAnalysis) => a.videos.filter((v) => ok(v) && v.score >= 1.8 && v.ageDays >= 3 && v.ageDays <= 730).sort((x, y) => y.score - x.score);
  const perChannel = new Map(comps.map((a) => [a.channel.id, outliersOf(a)]));
  const allOutliers = [...perChannel.values()].flat().sort((a, b) => b.score - a.score);
  const compIds = new Set(comps.map((a) => a.channel.id));
  const smallViral = [...viral.values()].filter((v) => ok(v) && !compIds.has(v.channelId) && (verdicts.get(v.channelId)?.encaje ?? 6) >= 6).sort((a, b) => b.ratio - a.ratio).slice(0, 6);
  if (!allOutliers.length && !smallViral.length) throw new Error(`No hay outliers de ${fmtLabel(req.format)} en estos competidores. Prueba con otro formato o más competidores.`);

  // ---------- 5) Miniaturas + ideas + plan
  set(4, 'Descargando miniaturas de los outliers');
  const dir = path.join(os.tmpdir(), 'nichefinder-thumbs', job.id);
  fs.mkdirSync(dir, { recursive: true });
  const variety: ScoredVideo[] = [];
  const used = new Map<string, number>();
  for (const v of allOutliers) {
    if ((used.get(v.channelId) ?? 0) >= 3) continue;
    used.set(v.channelId, (used.get(v.channelId) ?? 0) + 1);
    variety.push(v);
    if (variety.length >= 10) break;
  }
  const forThumbs = [...variety, ...smallViral.slice(0, 4)];
  const files: string[] = [];
  await Promise.all(
    forThumbs.map(async (v, i) => {
      try {
        const r = await fetch(`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) return;
        const file = `${String(i + 1).padStart(2, '0')}_${v.id}.jpg`;
        fs.writeFileSync(path.join(dir, file), Buffer.from(await r.arrayBuffer()));
        files.push(file);
      } catch {}
    }),
  );
  files.sort();

  set(4, 'Claude analiza las miniaturas y escribe ideas y plan (1-2 min)');
  const describe = (v: ScoredVideo | NicheVideo) =>
    `${v.title} — ${v.channelTitle}, ${num(v.views)} vistas, ${'score' in v ? `×${v.score.toFixed(1)} sobre lo normal del canal` : `×${(v as NicheVideo).ratio.toFixed(0)} sus suscriptores`}, ${Math.round(v.duration / 60)} min${v.isShort ? ', Short' : ''} [id: ${v.id}]`;
  const m = mainMetrics;
  const prompt = [
    `Quiero empezar un canal de YouTube FACELESS con esta idea:\n"""${req.idea}"""\nFormato: ${fmtLabel(req.format)}. Idioma del público: ${language || 'el de la idea'}. Soy principiante.`,
    m ? `\n## Niche Finder («${mainQuery}»)\nPuntuación ${m.score}/100 (${m.verdict}). Demanda ${m.demand}/100, competencia ${m.competition}/100, oportunidad para canales pequeños ${m.opportunity}/100, canales nuevos con tracción ${m.newChannelHits}. Mediana ${num(m.medianViews)} vistas. Duración media ${Math.round(m.avgDuration / 60)} min.` : '',
    '\n## Competidores (filtrados por encaje con la idea)',
    ...comps.map((a) => {
      const v = verdicts.get(a.channel.id);
      return `- ${a.channel.title}${a === reference ? ' (REFERENTE)' : ''}: ${num(a.channel.subscribers)} subs, mediana ${num(a.long.count ? a.long.medianViews : a.shorts.medianViews)} vistas, ${(a.long.uploadsPerWeek + a.shorts.uploadsPerWeek).toFixed(1)} vídeos/semana, duración media ${Math.round(a.long.avgDuration / 60)} min${v?.faceless ? ', faceless' : ''}. ${v?.motivo ?? ''}`;
    }),
    '\n## Outliers de la competencia',
    ...allOutliers.slice(0, 20).map((v) => '- ' + describe(v)),
    smallViral.length ? '\n## Virales de canales pequeños' : '',
    ...smallViral.map((v) => '- ' + describe(v)),
    `\n## Miniaturas\nEn el directorio actual están las miniaturas de los mejores: ${files.join(', ')}. El nombre incluye el id del vídeo. Ábrelas TODAS con Read y estúdialas (composición, caras/emociones, texto, colores, contraste, objeto protagonista).`,
    `\n## Qué necesito\nDevuelve SOLO un JSON:
{
  "resumen": "4-5 frases sencillas para un principiante: qué funciona en este nicho y dónde está su oportunidad",
  "formulas": [ 3-4 fórmulas de miniatura sacadas de las imágenes: { "nombre", "descripcion", "elementos": [3-5 elementos concretos], "texto": "uso del texto", "colores": "paleta y contraste", "ejemplos": ["ids de vídeo que la siguen"] } ],
  "ideas": [ 8 ideas en ${fmtLabel(req.format)}, que un canal faceless pueda producir: { "titulo": "título listo para publicar, estilo outliers", "angulo": "1-2 frases", "miniatura": "concepto concreto", "formula": "nombre de la fórmula", "basadoEn": ["ids de outliers"] } ],
  "patronesTitulo": ["3-4 patrones de título que se repiten"],
  "plan": { "formato": "qué tipo de vídeo hacer", "duracion": "duración recomendada", "frecuencia": "cuántos a la semana", "herramientas": ["3-5 herramientas o recursos faceless: voz, imágenes, mapas, edición…"], "primerosPasos": ["4-5 pasos concretos para los primeros 30 días"], "evitar": ["2-3 errores típicos en este nicho"] }
}`,
  ].join('\n');
  const reply = await askClaude(prompt, {
    system: 'Eres un estratega de YouTube faceless que ayuda a principiantes. Hablas claro y concreto, en el idioma de la idea. Te basas en los datos y en las miniaturas reales. Tu respuesta final es solo JSON válido.',
    tools: ['Read'],
    cwd: dir,
    timeoutMs: 420_000,
  });
  fs.rmSync(dir, { recursive: true, force: true });
  const creative = parseJsonReply<Creative>(reply.text);

  // ---------- 6) Panel en mapa
  set(5);
  const allVideos = new Map<string, ScoredVideo | NicheVideo>([...allOutliers, ...smallViral].map((v) => [v.id, v]));
  const thumbsOf = (ids?: string[]) => (ids ?? []).map((id) => allVideos.get(id)).filter(Boolean).slice(0, 4).map((v) => ({ id: v!.id, thumbnail: v!.thumbnail, title: v!.title, views: v!.views }));
  const card = (a: ChannelAnalysis, role: 'reference' | 'competitor') => {
    const v = verdicts.get(a.channel.id);
    return { ...cardFromAnalysis(a, 'competitor'), role, fit: v?.encaje, faceless: v?.faceless ?? null, reason: v?.motivo };
  };
  const videoData = (v: ScoredVideo | NicheVideo, score: number) => ({ videoId: v.id, title: v.title, thumbnail: v.thumbnail, views: v.views, score, channelTitle: v.channelTitle, isShort: v.isShort, channelId: v.channelId });

  const nodes: BoardNode[] = [];
  const edges: BoardEdge[] = [];
  const CW = 300; // tarjeta de canal
  const CH = 380;
  const VW = 240; // tarjeta de vídeo
  const VH = 230;

  // Centro: referente
  const refId = `ch-${reference.channel.id}`;
  nodes.push({ id: refId, type: 'channel', position: { x: -CW / 2, y: -CH / 2 }, data: card(reference, 'reference') as any });

  // Competidores en elipse horizontal y sus outliers hacia fuera
  const n = others.length;
  const RX = Math.max(960, n * 165);
  const RY = Math.max(780, n * 115);
  const RX2 = RX + 640;
  const RY2 = RY + 470;
  others.forEach((a, i) => {
    const ang = (i / n) * Math.PI * 2 - Math.PI / 2 + (n % 2 ? 0 : Math.PI / n);
    const cx = Math.cos(ang) * RX;
    const cy = Math.sin(ang) * RY;
    const id = `ch-${a.channel.id}`;
    nodes.push({ id, type: 'channel', position: { x: cx - CW / 2, y: cy - CH / 2 }, data: card(a, 'competitor') as any });
    edges.push({ id: `e-ref-${i}`, source: refId, target: id, ...sides(cx, cy), style: { strokeDasharray: '6 6' } });
    const outs = (perChannel.get(a.channel.id) ?? []).slice(0, n > 6 ? 2 : 3);
    outs.forEach((v, j) => {
      const spread = (j - (outs.length - 1) / 2) * (0.5 / Math.max(1, n / 4));
      const va = ang + spread;
      const vid = `vid-${v.id}`;
      nodes.push({ id: vid, type: 'video', position: { x: Math.cos(va) * RX2 - VW / 2, y: Math.sin(va) * RY2 - VH / 2 }, data: videoData(v, v.score) });
      edges.push({ id: `e-${vid}`, source: id, target: vid, ...sides(Math.cos(va) * RX2 - cx, Math.sin(va) * RY2 - cy) });
    });
  });
  // Outliers del propio referente, justo debajo del centro
  const refOuts = (perChannel.get(reference.channel.id) ?? []).slice(0, 3);
  refOuts.forEach((v, j) => {
    const vid = `vid-${v.id}`;
    if (nodes.some((x) => x.id === vid)) return;
    nodes.push({ id: vid, type: 'video', position: { x: (j - (refOuts.length - 1) / 2) * 260 - VW / 2, y: CH / 2 + 50 }, data: videoData(v, v.score) });
    edges.push({ id: `e-${vid}`, source: refId, target: vid, sourceHandle: 'b', targetHandle: 't' });
  });

  const left = -RX2 - VW / 2 - 220; // borde derecho del bloque izquierdo
  const right = RX2 + VW / 2 + 220; // borde izquierdo del bloque derecho
  const top = -RY2 - VH / 2 - 160; // borde inferior de la cabecera

  // Cabecera: idea, ficha del nicho y plan
  const headerH = 880;
  const plan2 = creative.plan ?? {};
  nodes.push({ id: 'frame-head', type: 'frame', position: { x: -1330, y: top - headerH - 60 }, data: { title: 'Tu idea · el nicho · cómo empezar', color: '#c98500' }, width: 2660, height: headerH + 80, zIndex: -1 });
  nodes.push({
    id: 'insight-idea',
    type: 'insight',
    position: { x: -1300, y: top - headerH },
    data: { icon: 'idea', title: plan.nombre || 'Tu idea', body: req.idea, bullets: [`Formato: ${fmtLabel(req.format)}`, `Búsquedas: ${plan.queries.join(' · ')}`, ...(creative.patronesTitulo ?? []).slice(0, 3).map((p) => `Título tipo: ${p}`)] },
  });
  nodes.push({
    id: 'insight-niche',
    type: 'insight',
    position: { x: -430, y: top - headerH },
    data: {
      icon: 'niche',
      title: 'Ficha del nicho',
      score: m?.score,
      verdict: m?.verdict,
      meters: m ? [['Demanda', m.demand], ['Oportunidad', m.opportunity], ['Canales nuevos', m.freshness], ['Competencia', m.competition]] : [],
      body: creative.resumen,
      bullets: [
        `Mediana de vistas: ${num(m?.medianViews ?? 0)}`,
        `Mediana de subs de la competencia: ${num(median(comps.map((a) => a.channel.subscribers)))}`,
        `Competidores faceless: ${comps.filter((a) => verdicts.get(a.channel.id)?.faceless).length} de ${comps.length}`,
      ],
    },
  });
  nodes.push({
    id: 'insight-plan',
    type: 'insight',
    position: { x: 440, y: top - headerH },
    data: {
      icon: 'plan',
      title: 'Plan para empezar (faceless)',
      bullets: [plan2.formato && `Formato: ${plan2.formato}`, plan2.duracion && `Duración: ${plan2.duracion}`, plan2.frecuencia && `Frecuencia: ${plan2.frecuencia}`].filter(Boolean),
      sections: [
        ['Herramientas', plan2.herramientas ?? []],
        ['Primeros 30 días', plan2.primerosPasos ?? []],
        ['Evita', plan2.evitar ?? []],
      ],
    },
  });
  edges.push({ id: 'e-head', source: 'insight-niche', target: refId, sourceHandle: 'b', targetHandle: 't' });

  // Izquierda: fórmulas de miniatura
  const formulas = creative.formulas ?? [];
  if (formulas.length) {
    const cols = 2;
    const rowsN = Math.ceil(formulas.length / cols);
    const w = cols * 480 + 40;
    const h = rowsN * 720 + 60;
    const x0 = left - w;
    const y0 = -h / 2;
    nodes.push({ id: 'frame-formulas', type: 'frame', position: { x: x0, y: y0 }, data: { title: 'Fórmulas de miniatura (de los outliers)', color: '#9085e9' }, width: w, height: h, zIndex: -1 });
    formulas.forEach((f, i) => nodes.push({ id: `formula-${i}`, type: 'formula', position: { x: x0 + 30 + (i % cols) * 480, y: y0 + 40 + Math.floor(i / cols) * 720 }, data: { ...f, examples: thumbsOf(f.ejemplos) } }));
  }

  // Derecha: ideas de vídeo
  const ideas = creative.ideas ?? [];
  if (ideas.length) {
    const cols = 2;
    const rowsN = Math.ceil(ideas.length / cols);
    const w = cols * 400 + 40;
    const h = rowsN * 540 + 60;
    const y0 = -h / 2;
    nodes.push({ id: 'frame-ideas', type: 'frame', position: { x: right, y: y0 }, data: { title: `Ideas de vídeo (${ideas.length})`, color: '#199e70' }, width: w, height: h, zIndex: -1 });
    ideas.forEach((idea, i) => nodes.push({ id: `idea-${i}`, type: 'idea', position: { x: right + 30 + (i % cols) * 400, y: y0 + 40 + Math.floor(i / cols) * 540 }, data: { ...idea, inspiration: thumbsOf(idea.basadoEn), status: 'pendiente' } }));
  }

  // Abajo: virales de canales pequeños
  if (smallViral.length) {
    const w = smallViral.length * 270 + 40;
    const y0 = RY2 + VH / 2 + 200;
    nodes.push({ id: 'frame-viral', type: 'frame', position: { x: -w / 2, y: y0 }, data: { title: 'Canales pequeños que lo están petando (vistas × sus subs)', color: '#d55181' }, width: w, height: VH + 80, zIndex: -1 });
    smallViral.forEach((v, i) => nodes.push({ id: `vid-${v.id}`, type: 'video', position: { x: -w / 2 + 30 + i * 270, y: y0 + 40 }, data: videoData(v, v.ratio) }));
  }

  const board = await createBoard(plan.nombre || truncate(req.idea, 50), req.idea, req.projectId);
  const analysis = analyzeCompetition(undefined, comps);
  analysis.ai = {
    text: `## Resumen\n\n${creative.resumen}\n\n## Plan para empezar\n\n${[plan2.formato && `- **Formato:** ${plan2.formato}`, plan2.duracion && `- **Duración:** ${plan2.duracion}`, plan2.frecuencia && `- **Frecuencia:** ${plan2.frecuencia}`].filter(Boolean).join('\n')}\n\n${(plan2.primerosPasos ?? []).map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\n## Fórmulas de miniatura\n\n${formulas.map((f) => `**${f.nombre}**: ${f.descripcion}`).join('\n\n')}\n\n## Ideas\n\n${ideas.map((x, i) => `${i + 1}. **${x.titulo}**: ${x.angulo}`).join('\n')}`,
    generatedAt: new Date().toISOString(),
    model: reply.model,
  };
  await saveBoard(board.id, { nodes, edges, analysis });

  job.boardId = board.id;
  job.status = 'done';
  job.detail = undefined;
}
