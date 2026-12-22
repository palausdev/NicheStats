import type { AiStrategy, Board, ChannelAnalysis, ChannelCardData, CompetitionAnalysis, FavoritesOverview, FavoriteVideo, NicheChannel, NicheResult, NicheSearchParams, SyncInfo, Video } from '@/lib/types';
import { num } from '@/lib/format';
import { analyzeChannel, analyzeCompetition, analyzeNiche, median } from './analysis';
import { askClaude, parseJsonReply } from './claude';
import { quotaToday } from './store';
import {
  channelVideos,
  countChannelVideos,
  favoriteChannelRows,
  findBoard,
  findNicheSearch,
  growthReference,
  insertNicheSearch,
  listBoards,
  listNicheSearches,
  rowToChannel,
  saveBoard,
  trackedChannelIds,
  upsertChannels,
  upsertVideos,
} from './repo';
import { backfillStatus, resolveId, syncChannel } from './sync';
import { getChannels, getVideos, searchVideoIds, suggest, YTError } from './youtube';

// ---------- Respuestas JSON
export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
}
export function fail(e: unknown) {
  const status = e instanceof YTError ? e.status : 500;
  let message = e instanceof Error ? e.message : String(e);
  // Drizzle envuelve el error real de Postgres: mostramos la causa, no la consulta entera
  const cause = (e as any)?.cause;
  if (/^Failed query/.test(message)) message = `Error al guardar en la base de datos: ${cause?.message ?? 'consulta rechazada'}`;
  if (status >= 500) console.error(e);
  return json({ error: message, reason: e instanceof YTError ? e.reason : undefined }, status);
}
export async function body<T = any>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

// ---------- Canales
/**
 * Análisis de un canal servido desde Postgres. Sincroniza solo lo necesario:
 * la primera vez descarga el canal; después solo vídeos nuevos y estadísticas caducadas.
 * `limit`: analizar solo los N vídeos más recientes (paneles); sin límite = historial completo.
 */
export async function channelAnalysis(input: string, opts: { force?: boolean; view?: boolean; limit?: number } = {}): Promise<ChannelAnalysis> {
  const id = await resolveId(input);
  const r = await syncChannel(id, { force: opts.force, view: opts.view });
  const channel = rowToChannel(r.row);
  const videos = await channelVideos(id, opts.limit);
  const sync: SyncInfo = {
    loaded: await countChannelVideos(id),
    total: channel.videoCount,
    backfilling: !!backfillStatus(id),
    backfillDone: r.row.backfillDone,
    checkedAt: r.row.videosSyncedAt?.toISOString(),
    newVideos: r.newVideos,
    fromDb: r.fromDb,
    quotaUsed: r.quotaUsed,
  };
  return { ...analyzeChannel(channel, videos, await growthReference(id), sync), favorite: !!r.row.favoritedAt };
}

/** Resumen de los canales favoritos con lo que ya hay guardado: no gasta cuota (el vigilante los mantiene al día). */
export async function favoritesOverview(): Promise<FavoritesOverview> {
  const rows = await favoriteChannelRows();
  const channels: FavoritesOverview['channels'] = [];
  const outliers: FavoriteVideo[] = [];
  for (const row of rows) {
    const channel = rowToChannel(row);
    const a = analyzeChannel(channel, await channelVideos(row.id), await growthReference(row.id));
    const recent = a.videos.filter((v) => v.ageDays <= 14);
    const main = a.long.count ? a.long : a.shorts;
    channels.push({
      id: channel.id,
      title: channel.title,
      handle: channel.handle,
      thumbnail: channel.thumbnail,
      subscribers: channel.subscribers,
      hiddenSubscribers: channel.hiddenSubscribers,
      videoCount: channel.videoCount,
      favoritedAt: row.favoritedAt!.toISOString(),
      growth: a.kpis.growth ?? null,
      lastUploadDaysAgo: a.kpis.lastUploadDaysAgo,
      last7: a.videos.filter((v) => v.ageDays <= 7).length,
      bestRecent: recent.length ? Math.max(...recent.map((v) => v.score)) : null,
      medianViews: main.medianViews,
      outlierRate: main.outlierRate,
      medianGapDays: a.kpis.medianGapDays,
      estMonthlyViews: a.kpis.estMonthlyViews,
      checkedAt: row.videosSyncedAt?.toISOString(),
    });
    for (const v of recent)
      if (v.score >= 2)
        outliers.push({ id: v.id, title: v.title, thumbnail: v.thumbnail, views: v.views, score: v.score, publishedAt: v.publishedAt, isShort: v.isShort, channelId: channel.id, channelTitle: channel.title });
  }
  outliers.sort((x, y) => y.score - x.score);
  return { channels, outliers: outliers.slice(0, 12) };
}

export function cardFromAnalysis(a: ChannelAnalysis, role: 'target' | 'competitor'): ChannelCardData {
  return {
    channelId: a.channel.id,
    title: a.channel.title,
    thumbnail: a.channel.thumbnail,
    handle: a.channel.handle,
    subscribers: a.channel.subscribers,
    views: a.channel.views,
    videoCount: a.channel.videoCount,
    medianViews: a.long.count ? a.long.medianViews : a.shorts.medianViews,
    outliers: a.outliers.length,
    uploadsPerWeek: a.long.uploadsPerWeek + a.shorts.uploadsPerWeek,
    lastUploadDaysAgo: a.kpis.lastUploadDaysAgo,
    shortsShare: a.sampleSize ? a.shorts.count / a.sampleSize : 0,
    updatedAt: new Date().toISOString(),
    role,
    topOutliers: a.outliers.slice(0, 6).map((v) => ({ id: v.id, title: v.title, thumbnail: v.thumbnail, views: v.views, score: v.score })),
  };
}

/** Busca competidores a partir de las palabras clave que mejor funcionan en el canal (≈100 unidades). */
export async function discoverCompetitors(channelId: string, exclude: string[] = []): Promise<NicheChannel[]> {
  const a = await channelAnalysis(channelId, { limit: 200 });
  // 1) Palabras clave que el propio creador declara en el canal, 2) términos más repetidos en sus títulos
  const declared = (a.channel.keywords ?? '')
    .match(/"[^"]+"|\S+/g)
    ?.map((k) => k.replace(/"/g, '').trim())
    .filter((k) => k.length > 2 && k.toLowerCase() !== a.channel.title.toLowerCase())
    .slice(0, 3) ?? [];
  const fromTitles = a.keywords
    .filter((k) => k.count >= 3)
    .sort((x, y) => y.count * Math.max(1, Math.min(3, y.medianScore)) - x.count * Math.max(1, Math.min(3, x.medianScore)))
    .map((k) => k.term)
    .filter((t) => !declared.some((d) => d.toLowerCase().includes(t)))
    .slice(0, Math.max(2, 4 - declared.length));
  const kws = [...declared, ...fromTitles];
  const q = kws.length ? kws.join('|') : a.channel.title;
  const lang = a.videos.find((v) => v.language)?.language?.slice(0, 2);
  const ids = await searchVideoIds({ q, order: 'relevance', relevanceLanguage: lang, regionCode: a.channel.country, pages: 1 });
  const vids = await getVideos(ids);
  const skip = new Set([channelId, ...exclude]);
  const chIds = [...new Set(vids.map((v) => v.channelId))].filter((id) => !skip.has(id));
  const chans = await getChannels(chIds);
  await upsertVideos(vids);
  await upsertChannels(chans);
  const { channels } = analyzeNiche(vids.filter((v) => !skip.has(v.channelId)), chans);
  // Prioriza canales de tamaño comparable
  const subs = Math.max(1, a.channel.subscribers);
  return channels
    .map((c) => ({ c, rank: c.appearances * 3 + Math.log10(c.resultViews + 1) - Math.abs(Math.log10(Math.max(1, c.subscribers) / subs)) * 1.5 }))
    .sort((x, y) => y.rank - x.rank)
    .map((x) => x.c)
    .slice(0, 20);
}

// ---------- Niche finder
const DURATIONS: Record<NicheSearchParams['format'], string[]> = {
  all: ['any'],
  long: ['medium', 'long'], // > 4 min
  medium: ['medium'], // 4-20 min
  longOnly: ['long'], // > 20 min
  shorts: ['short'],
};

function nicheKey(p: NicheSearchParams) {
  return JSON.stringify([p.q.trim().toLowerCase(), p.publishedWithin, p.format, p.order, p.region || '', p.language || '', p.pages]);
}

/** Búsqueda de nicho. Si la misma búsqueda se hizo en las últimas 24 h se sirve desde la base de datos (0 unidades). */
export async function nicheSearch(p: NicheSearchParams, opts: { refresh?: boolean } = {}): Promise<NicheResult> {
  const key = nicheKey(p);
  if (!opts.refresh) {
    const hit = await findNicheSearch(key, 24 * 3600_000);
    if (hit && (hit.result as any)?.videos) return { ...(hit.result as NicheResult), id: hit.id, saved: hit.saved, fromCache: true, quotaUsed: 0 };
  }
  const before = await quotaToday();
  // Redondeado al día para que la caché funcione entre búsquedas iguales
  const publishedAfter = p.publishedWithin > 0 ? new Date(Date.now() - p.publishedWithin * 86400_000).toISOString().slice(0, 10) + 'T00:00:00Z' : undefined;
  const ids: string[] = [];
  for (const d of DURATIONS[p.format] ?? ['any'])
    ids.push(
      ...(await searchVideoIds({
        q: p.q,
        order: p.order,
        publishedAfter,
        videoDuration: d,
        regionCode: p.region || undefined,
        relevanceLanguage: p.language || undefined,
        pages: Math.min(3, Math.max(1, p.pages)),
      })),
    );
  const all = await getVideos([...new Set(ids)]);
  const channels = await getChannels(all.map((v) => v.channelId));
  // Todo lo que pedimos se guarda: así al entrar en estos canales o vídeos ya tenemos datos
  await upsertVideos(all);
  await upsertChannels(channels);

  const inFormat = (v: Video) => (p.format === 'all' ? true : p.format === 'shorts' ? v.isShort : !v.isShort);
  const r = analyzeNiche(all.filter(inFormat), channels);
  const suggestions = await suggest(p.q, p.language || 'es');
  const result = { params: p, fetchedAt: new Date().toISOString(), ...r, suggestions, quotaUsed: (await quotaToday()) - before };
  const row = await insertNicheSearch({ q: p.q.trim(), paramsKey: key, params: p, result, score: r.metrics.score, medianViews: r.metrics.medianViews, verdict: r.metrics.verdict });
  return { ...result, id: row.id, saved: false, fromCache: false };
}

// ---------- Paneles
export async function getBoard(id: string): Promise<Board> {
  const b = await findBoard(id);
  if (!b) throw new YTError('Panel no encontrado', 404);
  return b;
}

export async function updateBoard(id: string, patch: Partial<Board>): Promise<Board> {
  const b = await saveBoard(id, patch);
  if (!b) throw new YTError('Panel no encontrado', 404);
  return b;
}

function boardChannels(b: Board) {
  const nodes = b.nodes.filter((n) => n.type === 'channel' && n.data?.channelId);
  const target = b.targetChannelId ?? nodes.find((n) => n.data.role === 'target')?.data.channelId;
  const competitors = [...new Set(nodes.map((n) => n.data.channelId as string))].filter((id) => id !== target);
  return { target, competitors };
}

export async function refreshBoard(id: string): Promise<Board> {
  const b = await getBoard(id);
  const { target } = boardChannels(b);
  const nodes = [...b.nodes];
  for (const n of nodes) {
    if (n.type !== 'channel' || !n.data?.channelId) continue;
    const a = await channelAnalysis(n.data.channelId, { limit: 200, force: true });
    n.data = { ...n.data, ...cardFromAnalysis(a, n.data.channelId === target ? 'target' : 'competitor') };
  }
  return updateBoard(id, { nodes });
}

export async function boardAnalysis(id: string): Promise<CompetitionAnalysis> {
  const b = await getBoard(id);
  const { target, competitors } = boardChannels(b);
  if (!competitors.length) throw new YTError('Añade al menos un canal competidor al panel.', 400);
  const targetA = target ? await channelAnalysis(target, { limit: 200 }) : undefined;
  const comps: ChannelAnalysis[] = [];
  for (const c of competitors) comps.push(await channelAnalysis(c, { limit: 200 }));
  const analysis = analyzeCompetition(targetA, comps);
  if (b.analysis?.ai) analysis.ai = b.analysis.ai;
  await updateBoard(id, { analysis });
  return analysis;
}

const fmt = num;

export async function boardAI(id: string, extra?: string): Promise<CompetitionAnalysis> {
  const b = await getBoard(id);
  const analysis = b.analysis ?? (await boardAnalysis(id));
  const { target } = boardChannels(b);
  const targetA = target ? await channelAnalysis(target, { limit: 200 }) : undefined;
  const notes = b.nodes.filter((n) => n.type === 'note' || n.type === 'text').map((n) => `- ${n.data.text}`).filter((t) => t.length > 3).slice(0, 30);

  const lines: string[] = [];
  if (targetA) {
    lines.push(`## Canal objetivo: ${targetA.channel.title} (${fmt(targetA.channel.subscribers)} subs, ${targetA.channel.videoCount} vídeos)`);
    lines.push(`Mediana vistas largos: ${fmt(targetA.long.medianViews)} · Shorts: ${fmt(targetA.shorts.medianViews)} · ${(targetA.long.uploadsPerWeek + targetA.shorts.uploadsPerWeek).toFixed(1)} vídeos/semana`);
    lines.push('Últimos 15 títulos (vistas, ×outlier):');
    for (const v of targetA.videos.slice(0, 15)) lines.push(`- ${v.title} — ${fmt(v.views)} (×${v.score.toFixed(1)})${v.isShort ? ' [Short]' : ''}`);
    lines.push('Sus mejores outliers:');
    for (const v of targetA.outliers.slice(0, 8)) lines.push(`- ${v.title} — ${fmt(v.views)} (×${v.score.toFixed(1)})`);
  }
  lines.push('\n## Competidores');
  for (const r of analysis.rows)
    lines.push(`- ${r.title}: ${fmt(r.subscribers)} subs, mediana ${fmt(r.medianViews)} vistas, ${r.uploadsPerWeek.toFixed(1)}/sem, outliers ${(r.outlierRate * 100).toFixed(0)}%, duración media ${r.avgDurationMin.toFixed(0)} min, shorts ${(r.shortsShare * 100).toFixed(0)}%`);
  lines.push('\n## Top outliers de la competencia');
  for (const v of analysis.topOutliers.slice(0, 25)) lines.push(`- [${v.channelTitle}] ${v.title} — ${fmt(v.views)} vistas, ×${v.score.toFixed(1)}, ${Math.round(v.duration / 60)} min [id: ${v.id}]${v.isShort ? ' [Short]' : ''}`);
  lines.push('\n## Términos con tracción (×mediana sobre la media, nº vídeos, veces cubierto por el objetivo)');
  for (const o of analysis.opportunities.slice(0, 15)) lines.push(`- ${o.term}: ×${o.medianScore.toFixed(1)}, ${o.competitorVideos} vídeos, cubierto ${o.coveredByTarget}`);
  lines.push('\n## Duración (mediana ×outlier)');
  lines.push(analysis.bestDuration.filter((d) => d.count).map((d) => `${d.label}: ×${d.medianScore.toFixed(2)} (${d.count})`).join(' · '));
  if (notes.length) lines.push('\n## Notas del usuario en el panel\n' + notes.join('\n'));
  if (extra) lines.push('\n## Petición adicional del usuario\n' + extra);

  const system =
    'Eres un estratega experto en crecimiento de canales de YouTube (sobre todo faceless). Respondes en español, de forma directa y accionable. Basas tus conclusiones en los datos y avisas cuando un dato es débil (pocas muestras). Tu respuesta final es solo JSON válido.';
  const prompt = `Analiza la competencia de este canal y dime dónde tirar.\n\n${lines.join('\n')}\n\nDevuelve SOLO un JSON con esta forma:
{
  "titulo": "título corto del análisis",
  "diagnostico": "3-4 frases: situación del canal objetivo frente a la competencia (puedes usar **negritas**)",
  "avisos": ["datos débiles o con poca muestra que conviene no sobrevalorar"],
  "angulos": [ 3 ángulos o temas concretos donde tirar: { "nombre": "nombre corto", "evidencia": ["2-3 outliers o datos que lo respaldan, con su ×"], "porque": "1-2 frases", "recomendacion": "1 frase accionable" } ],
  "ideas": [ 9 ideas de vídeo, 3 por ángulo: { "titulo": "título listo para publicar (estilo outliers)", "angulo": "1 frase de por qué funciona", "miniatura": "concepto de miniatura concreto", "grupo": 1, 2 o 3 (el ángulo al que pertenece), "basadoEn": ["ids de outliers en que se inspira"] } ],
  "formato": { "duracion": "…", "shorts": "sí/no y cómo", "frecuencia": "…", "dia": "…", "notas": "1 frase" },
  "evitar": ["3 cosas que evitar"]
}`;

  const r = await askClaude(prompt, { system, timeoutMs: 300_000 });
  const strategy = parseJsonReply<AiStrategy>(r.text);
  const updated = { ...analysis, ai: { text: strategyMarkdown(strategy), strategy, generatedAt: new Date().toISOString(), model: r.model } };
  await updateBoard(id, { analysis: updated });
  return updated;
}

/** Versión en Markdown de la estrategia (para la pestaña IA y para copiar). */
export function strategyMarkdown(s: AiStrategy) {
  const out: string[] = [`# ${s.titulo}`, '', '## Diagnóstico', '', s.diagnostico];
  if (s.avisos?.length) out.push('', ...s.avisos.map((a) => `> ⚠️ ${a}`));
  out.push('', '## Dónde tirar');
  s.angulos.forEach((a, i) => {
    out.push('', `### ${i + 1}. ${a.nombre}`, '', ...a.evidencia.map((e) => `- ${e}`), '', `**Por qué:** ${a.porque}`, '', `**Recomendación:** ${a.recomendacion}`);
    const ideas = s.ideas.filter((x) => x.grupo === i + 1);
    if (ideas.length) out.push('', '**Ideas:**', ...ideas.map((x) => `- **${x.titulo}** — ${x.angulo} _Miniatura: ${x.miniatura}_`));
  });
  const f = s.formato ?? {};
  out.push('', '## Formato y cadencia', '', ...[f.duracion && `- **Duración:** ${f.duracion}`, f.shorts && `- **Shorts:** ${f.shorts}`, f.frecuencia && `- **Frecuencia:** ${f.frecuencia}`, f.dia && `- **Día:** ${f.dia}`, f.notas && `- ${f.notas}`].filter(Boolean) as string[]);
  if (s.evitar?.length) out.push('', '## Qué evitar', '', ...s.evitar.map((e) => `- ${e}`));
  return out.join('\n');
}

export async function channelAI(input: string): Promise<{ text: string; model: string }> {
  const a = await channelAnalysis(input, { limit: 300 });
  const lines = [
    `Canal: ${a.channel.title} (${fmt(a.channel.subscribers)} subs, ${fmt(a.channel.views)} vistas, ${a.channel.videoCount} vídeos, creado ${a.channel.publishedAt.slice(0, 10)})`,
    `Descripción: ${a.channel.description.slice(0, 400)}`,
    `Largos: mediana ${fmt(a.long.medianViews)}, ${a.long.uploadsPerWeek.toFixed(1)}/sem, outliers ${(a.long.outlierRate * 100).toFixed(0)}% · Shorts: mediana ${fmt(a.shorts.medianViews)}, ${a.shorts.uploadsPerWeek.toFixed(1)}/sem`,
    'Top outliers:',
    ...a.outliers.slice(0, 15).map((v) => `- ${v.title} — ${fmt(v.views)} (×${v.score.toFixed(1)}, ${Math.round(v.duration / 60)} min)`),
    'Vídeos que peor rinden (recientes):',
    ...[...a.videos].filter((v) => v.ageDays > 7).slice(0, 40).sort((x, y) => x.score - y.score).slice(0, 8).map((v) => `- ${v.title} — ${fmt(v.views)} (×${v.score.toFixed(2)})`),
    'Palabras clave con mejor rendimiento: ' + a.keywords.slice(0, 15).map((k) => `${k.term} ×${k.medianScore.toFixed(1)}`).join(', '),
    'Duración: ' + a.byDuration.filter((d) => d.count).map((d) => `${d.label} ×${d.medianScore.toFixed(2)} (${d.count})`).join(' · '),
  ];
  return askClaude(
    `Analiza este canal de YouTube.\n\n${lines.join('\n')}\n\nEntrega en Markdown: 1) Qué hace que sus outliers funcionen (patrones de tema, título y formato). 2) Qué no funciona. 3) Si yo quisiera competir en este nicho, 5 ideas de vídeo con título y por qué. 4) Puntos débiles del canal que puedo aprovechar.`,
    { system: 'Eres un analista experto de YouTube. Respondes en español, de forma concreta y basada en los datos.' },
  );
}

export async function recentStats() {
  const boards = await listBoards();
  const niches = await listNicheSearches({ saved: true, limit: 200 });
  return {
    boards: boards.length,
    niches: niches.length,
    channelsTracked: (await trackedChannelIds()).length,
    medianNicheScore: median(niches.map((n) => n.score)),
  };
}
