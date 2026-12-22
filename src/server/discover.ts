// «Outliers del día» y clasificación de canales (faceless / presentador / medio).
// · Una vez al día: por cada categoría, los vídeos largos con más vistas de los últimos 3 días.
// · Se quitan medios y youtubers que salen en cámara: primero por reglas y después con Claude,
//   que lee la descripción y los últimos títulos (RSS, gratis). La clasificación se guarda por canal.
import { eq, inArray } from 'drizzle-orm';
import type { Channel, Video } from '@/lib/types';
import { NICHE_CATEGORIES, categoryQuery, type ChannelKind } from '@/lib/niches';
import { matchesLanguage } from '@/lib/languages';
import { truncate } from '@/lib/text';
import { num } from '@/lib/format';
import { getDb, schema as s } from './db';
import { askClaude, claudeLoggedIn, parseJsonReply } from './claude';
import { upsertChannels, upsertVideos } from './repo';
import { getSetting, quotaToday } from './store';
import { getChannels, getVideos, rssLatest, searchVideoIds } from './youtube';

const DAY = 86400_000;
const dayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

// ---------- Clasificación de canales
const MEDIA_WORDS = /\b(tv|televisi[oó]n|noticias|news|canal \d+|radio|diario|peri[oó]dico|informativos?|telediario|vevo|records|music|m[uú]sica oficial|official music)\b/i;
/** Lo mismo en los demás idiomas del feed (sin \b: no funciona con acentos ni con japonés). */
const MEDIA_WORDS_INTL = /not[ií]cias|jornal (da|do|nacional)|notizie|telegiornale|actualit[ée]s|journal t[ée]l[ée]vis[ée]|nachrichten|tagesschau|ニュース|テレビ|放送|新聞|公式チャンネル/i;

/** Reglas rápidas: medios evidentes sin gastar IA. */
function obviousKind(c: { title: string; description: string; videoCount: number }): ChannelKind | null {
  if (c.videoCount > 20_000) return 'medio';
  if (MEDIA_WORDS.test(c.title) || MEDIA_WORDS_INTL.test(c.title) || /\b(vevo|topic)\b/i.test(c.title)) return 'medio';
  return null;
}

/** Clasifica los canales que aún no lo están. Devuelve el tipo de cada canal pedido. */
export async function classifyChannels(ids: string[], onProgress?: (done: number, total: number) => void): Promise<Map<string, { kind: ChannelKind; reason: string }>> {
  const db = await getDb();
  const uniq = [...new Set(ids)];
  if (!uniq.length) return new Map();
  const rows = await db.select().from(s.channels).where(inArray(s.channels.id, uniq));
  const out = new Map<string, { kind: ChannelKind; reason: string }>();
  const pending: typeof rows = [];
  for (const r of rows) {
    if (r.kind) out.set(r.id, { kind: r.kind as ChannelKind, reason: r.kindReason ?? '' });
    else {
      const k = obviousKind(r);
      if (k) {
        out.set(r.id, { kind: k, reason: 'Medio o cadena (por nombre o tamaño del catálogo)' });
        await db.update(s.channels).set({ kind: k, kindReason: 'Medio o cadena (por nombre o tamaño del catálogo)', kindAt: new Date() }).where(eq(s.channels.id, r.id));
      } else pending.push(r);
    }
  }
  // Sin IA configurada se quedan sin clasificar (se reintenta cuando la haya)
  if (!(await claudeLoggedIn())) return out;
  // Claude, en lotes de 30 (3 lotes a la vez), con descripción + últimos títulos (RSS)
  const batches: (typeof pending)[] = [];
  for (let i = 0; i < pending.length; i += 30) batches.push(pending.slice(i, i + 30));
  let done = 0;
  const runBatch = async (batch: typeof pending) => {
    const titles = new Map<string, string[]>();
    await Promise.all(batch.map(async (c) => titles.set(c.id, ((await rssLatest(c.id)) ?? []).map((x) => x.title).slice(0, 10))));
    try {
      const r = await askClaude(
        `Clasifica estos canales de YouTube según quién hace el contenido:
- "faceless": el creador NO sale en cámara (voz en off, animación, IA, material de archivo, recopilaciones, mapas, documentales narrados).
- "presentador": un youtuber, streamer o persona que sale en cámara habitualmente (vlogs, reacciones, entrevistas, tertulias, podcasts con cámara).
- "medio": cadena de televisión, periódico, radio, productora o marca oficial.
- "otro": música, deportes oficiales u otra cosa.

${batch
  .map((c) => `### ${c.id} · ${c.title} · ${num(c.subscribers)} subs · ${c.videoCount} vídeos
Descripción: ${truncate((c.description ?? '').replace(/\s+/g, ' '), 220) || '(sin descripción)'}
Últimos títulos: ${(titles.get(c.id) ?? []).join(' | ') || '(no disponibles)'}`)
  .join('\n\n')}

Devuelve SOLO un JSON: {"canales": [{"id": "UC…", "tipo": "faceless|presentador|medio|otro", "motivo": "máx. 10 palabras"}]}`,
        { system: 'Eres analista de canales de YouTube. Respondes solo con JSON válido.', timeoutMs: 180_000 },
      );
      const list = parseJsonReply<{ canales: { id: string; tipo: ChannelKind; motivo: string }[] }>(r.text).canales ?? [];
      for (const c of list) {
        if (!batch.some((b) => b.id === c.id)) continue;
        const kind: ChannelKind = ['faceless', 'presentador', 'medio', 'otro'].includes(c.tipo) ? c.tipo : 'otro';
        out.set(c.id, { kind, reason: c.motivo ?? '' });
        await db.update(s.channels).set({ kind, kindReason: c.motivo ?? '', kindAt: new Date() }).where(eq(s.channels.id, c.id));
      }
    } catch (e) {
      console.error('[discover] no se pudieron clasificar canales:', (e as Error).message);
    }
    done += batch.length;
    onProgress?.(done, pending.length);
  };
  for (let i = 0; i < batches.length; i += 3) await Promise.all(batches.slice(i, i + 3).map(runBatch));
  return out;
}

// ---------- Feed del día
/** ¿El vídeo es del idioma pedido? Usa el idioma que declara YouTube; si no lo hay, el título. */
function inLanguage(v: Video, lang: string) {
  return matchesLanguage(v.title, v.language, lang);
}

export interface FeedItem {
  video: Pick<Video, 'id' | 'title' | 'thumbnail' | 'publishedAt' | 'duration' | 'views' | 'likes' | 'comments' | 'channelId' | 'channelTitle' | 'isShort'>;
  channel: { id: string; title: string; thumbnail: string; subscribers: number; videoCount: number; publishedAt: string; ageDays: number; kind: ChannelKind | null; reason: string };
  category: string;
  ratio: number; // vistas ÷ suscriptores
  viewsPerDay: number;
  ageHours: number;
  isNewChannel: boolean;
  score: number;
}

export interface DailyFeed {
  day: string;
  lang: string;
  generatedAt: string;
  quotaUsed: number;
  categories: string[];
  nuevos: FeedItem[]; // canales de menos de 1 año
  grandes: FeedItem[]; // canales faceless de +100K
  porCategoria: Record<string, FeedItem[]>;
  descartados: { medio: number; presentador: number; otro: number };
  /** true si se generó sin IA: los canales no están clasificados y pueden no ser faceless. */
  sinClasificar?: boolean;
}

export interface FeedJob {
  status: 'running' | 'done' | 'error';
  step: string;
  progress: number; // 0-1
  error?: string;
}

const g = globalThis as unknown as { __nfFeedJobs?: Map<string, FeedJob> };
const jobs = (g.__nfFeedJobs ??= new Map());
const feedId = (day: string, lang: string) => `${day}:${lang}`;

export async function getFeed(lang: string, day = dayKey()): Promise<DailyFeed | null> {
  const db = await getDb();
  const [r] = await db.select().from(s.dailyFeeds).where(eq(s.dailyFeeds.id, feedId(day, lang)));
  if (r) return r.result as DailyFeed;
  return null;
}

/** El último feed disponible (aunque sea de otro día), para enseñar algo mientras se genera el de hoy. */
export async function latestFeed(lang: string): Promise<DailyFeed | null> {
  const db = await getDb();
  const rows = await db.select().from(s.dailyFeeds).where(eq(s.dailyFeeds.lang, lang));
  rows.sort((a, b) => b.day.localeCompare(a.day));
  return (rows[0]?.result as DailyFeed) ?? null;
}

/** Idiomas que ya tienen el feed de hoy. */
export async function feedLangsToday(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select({ lang: s.dailyFeeds.lang }).from(s.dailyFeeds).where(eq(s.dailyFeeds.day, dayKey()));
  return rows.map((r) => r.lang);
}

export function feedJob(lang: string) {
  return jobs.get(feedId(dayKey(), lang));
}

export async function feedCategories(): Promise<string[]> {
  return getSetting<string[]>('feedCategories', NICHE_CATEGORIES.filter((c) => c.feed).map((c) => c.key));
}

/** Arranca la generación (si no está ya en marcha). */
export function startFeed(lang: string, force = false): FeedJob {
  const key = feedId(dayKey(), lang);
  const running = jobs.get(key);
  if (running?.status === 'running') return running;
  const job: FeedJob = { status: 'running', step: 'Preparando', progress: 0 };
  jobs.set(key, job);
  buildFeed(lang, job, force).catch((e) => {
    console.error('[discover]', e);
    job.status = 'error';
    job.error = e instanceof Error ? e.message : String(e);
  });
  return job;
}

async function buildFeed(lang: string, job: FeedJob, force: boolean) {
  const day = dayKey();
  if (!force && (await getFeed(lang, day))) {
    job.status = 'done';
    return;
  }
  const before = await quotaToday();
  const enabled = await feedCategories();
  const list = NICHE_CATEGORIES.filter((c) => enabled.includes(c.key));
  // Últimos 3 días (redondeado al día para aprovechar la caché)
  const publishedAfter = new Date(Date.now() - 3 * DAY).toISOString().slice(0, 10) + 'T00:00:00Z';
  const found = new Map<string, { v: Video; category: string }>();
  let n = 0;
  for (const c of list) {
    for (const duration of ['medium', 'long']) {
      job.step = `Buscando outliers de ${c.label.toLowerCase()} (${duration === 'medium' ? '4-20 min' : '+20 min'})`;
      job.progress = (n++ / (list.length * 2)) * 0.6;
      const ids = await searchVideoIds({ q: categoryQuery(c, lang), order: 'viewCount', publishedAfter, videoDuration: duration, relevanceLanguage: lang || undefined, pages: 1 });
      for (const v of await getVideos(ids)) if (!v.isShort && !found.has(v.id) && inLanguage(v, lang)) found.set(v.id, { v, category: c.key });
    }
  }
  job.step = 'Guardando vídeos y canales';
  job.progress = 0.65;
  const vids = [...found.values()].map((x) => x.v);
  const chans = await getChannels(vids.map((v) => v.channelId));
  await upsertVideos(vids);
  await upsertChannels(chans);

  // Solo clasificamos los canales con vídeos que pueden entrar en las listas (los ~80 mejores)
  const pre = new Map(chans.map((c) => [c.id, c]));
  const best = new Map<string, Map<string, number>>(); // categoría → canal → mejor puntuación
  for (const { v, category } of found.values()) {
    const c = pre.get(v.channelId);
    if (!c) continue;
    const ageHours = Math.max(1, (Date.now() - +new Date(v.publishedAt)) / 3600_000);
    const ratio = c.subscribers > 0 ? v.views / c.subscribers : 50;
    const sc = Math.log10((v.views / ageHours) * 24 + 1) + Math.min(ratio, 50) / 10 + ((Date.now() - +new Date(c.publishedAt)) / DAY < 365 ? 1.5 : 0) + (c.subscribers >= 100_000 ? 0.4 : 0);
    const m = best.get(category) ?? best.set(category, new Map()).get(category)!;
    m.set(c.id, Math.max(m.get(c.id) ?? 0, sc));
  }
  // Los 20 mejores canales de cada categoría
  const toClassify = [...new Set([...best.values()].flatMap((m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([id]) => id)))];
  job.step = `Clasificando ${toClassify.length} canales (faceless, presentador o medio)`;
  job.progress = 0.7;
  const conIA = await claudeLoggedIn();
  const candidatos = new Set(toClassify);
  const kinds = await classifyChannels(toClassify, (d, t) => {
    job.step = `Clasificando canales con Claude (${d}/${t})`;
    job.progress = 0.7 + (d / Math.max(1, t)) * 0.25;
  });

  job.step = 'Ordenando';
  job.progress = 0.95;
  const cmap = new Map<string, Channel>(chans.map((c) => [c.id, c]));
  const descartados = { medio: 0, presentador: 0, otro: 0 };
  const items: FeedItem[] = [];
  for (const { v, category } of found.values()) {
    const c = cmap.get(v.channelId);
    if (!c) continue;
    const k = kinds.get(c.id);
    if (!k && (conIA || !candidatos.has(c.id))) continue; // sin IA se enseñan sin clasificar
    if (k && k.kind !== 'faceless') {
      descartados[k.kind as 'medio' | 'presentador' | 'otro']++;
      continue;
    }
    const ageHours = Math.max(1, (Date.now() - +new Date(v.publishedAt)) / 3600_000);
    const ageDays = (Date.now() - +new Date(c.publishedAt)) / DAY;
    const ratio = c.subscribers > 0 ? v.views / c.subscribers : v.views > 0 ? 50 : 0;
    const viewsPerDay = (v.views / ageHours) * 24;
    const isNewChannel = ageDays < 365;
    const score = Math.log10(viewsPerDay + 1) + Math.min(ratio, 50) / 10 + (isNewChannel ? 1.5 : 0) + (c.subscribers >= 100_000 ? 0.4 : 0);
    items.push({
      video: { id: v.id, title: v.title, thumbnail: v.thumbnail, publishedAt: v.publishedAt, duration: v.duration, views: v.views, likes: v.likes, comments: v.comments, channelId: v.channelId, channelTitle: v.channelTitle, isShort: v.isShort },
      channel: { id: c.id, title: c.title, thumbnail: c.thumbnail, subscribers: c.subscribers, videoCount: c.videoCount, publishedAt: c.publishedAt, ageDays, kind: k?.kind ?? null, reason: k?.reason ?? '' },
      category,
      ratio,
      viewsPerDay,
      ageHours,
      isNewChannel,
      score,
    });
  }
  items.sort((a, b) => b.score - a.score);
  // Como mucho 2 vídeos por canal en cada lista, para que haya variedad
  const varied = (list: FeedItem[], max: number) => {
    const per = new Map<string, number>();
    return list
      .filter((x) => {
        const k = (per.get(x.channel.id) ?? 0) + 1;
        per.set(x.channel.id, k);
        return k <= 2;
      })
      .slice(0, max);
  };
  const feed: DailyFeed = {
    day,
    lang,
    generatedAt: new Date().toISOString(),
    quotaUsed: (await quotaToday()) - before,
    categories: list.map((c) => c.key),
    nuevos: varied(items.filter((x) => x.isNewChannel), 12),
    grandes: varied(items.filter((x) => x.channel.subscribers >= 100_000).sort((a, b) => b.viewsPerDay - a.viewsPerDay), 12),
    porCategoria: Object.fromEntries(list.map((c) => [c.key, varied(items.filter((x) => x.category === c.key), 12)])),
    descartados,
    sinClasificar: !conIA,
  };
  const db = await getDb();
  const id = feedId(day, lang);
  await db
    .insert(s.dailyFeeds)
    .values({ id, day, lang, result: feed, quotaUsed: feed.quotaUsed })
    .onConflictDoUpdate({ target: s.dailyFeeds.id, set: { result: feed, quotaUsed: feed.quotaUsed, createdAt: new Date() } });
  job.status = 'done';
  job.progress = 1;
  job.step = 'Listo';
}

/** Lo usa el vigilante: genera el feed del día una vez, a partir de las 7:00 y si queda cuota. */
export async function ensureDailyFeed() {
  if (!(await getSetting<boolean>('feedAuto', false))) return;
  const hour = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: 'numeric', hourCycle: 'h23' }).format(new Date());
  if (hour < 7) return;
  if ((await quotaToday()) > 7000) return;
  const lang = await getSetting<string>('feedLanguage', 'es');
  if (await getFeed(lang)) return;
  startFeed(lang);
}
