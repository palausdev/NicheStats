// Ficha de un vídeo: estadísticas, contexto en su canal, historial de vistas, cambios (título,
// descripción, tags y miniatura), comentarios y resumen con IA.
// YouTube no da el historial de cambios: lo construimos nosotros a partir de que el vídeo entra en seguimiento.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import type { ScoredVideo, Video } from '@/lib/types';
import { num } from '@/lib/format';
import { median, tokenize } from './analysis';
import { askClaude, parseJsonReply } from './claude';
import { dataDir } from './env';
import { getDb, schema as s } from './db';
import { addVideoChange, channelVideos, getChannelRow, upsertVideos, videoChangesOf, videoHistory } from './repo';
import { channelAnalysis } from './services';
import { getComments, getVideoFull, type VideoExtra } from './youtube';

const THUMBS_DIR = dataDir('thumbs');

export async function ensureTracked(videoId: string) {
  const db = await getDb();
  await db.insert(s.trackedVideos).values({ videoId }).onConflictDoNothing();
}

/** Descarga la miniatura y la compara con la anterior; si cambió, guarda ambas y apunta el cambio. */
export async function checkThumbnail(videoId: string): Promise<boolean> {
  const db = await getDb();
  const [t] = await db.select().from(s.trackedVideos).where(eq(s.trackedVideos.videoId, videoId));
  if (!t) return false;
  let buf: Buffer | null = null;
  for (const q of ['maxresdefault', 'hqdefault']) {
    try {
      const r = await fetch(`https://i.ytimg.com/vi/${videoId}/${q}.jpg`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        buf = Buffer.from(await r.arrayBuffer());
        break;
      }
    } catch {}
  }
  if (!buf) return false;
  const hash = crypto.createHash('sha1').update(buf).digest('hex');
  if (hash === t.thumbHash) {
    await db.update(s.trackedVideos).set({ lastChecked: new Date() }).where(eq(s.trackedVideos.videoId, videoId));
    return false;
  }
  const dir = path.join(THUMBS_DIR, videoId);
  fs.mkdirSync(dir, { recursive: true });
  const file = `${Date.now()}.jpg`;
  fs.writeFileSync(path.join(dir, file), buf);
  if (t.thumbHash) await addVideoChange(videoId, 'thumbnail', t.thumbFile, file);
  await db.update(s.trackedVideos).set({ thumbHash: hash, thumbFile: file, lastChecked: new Date() }).where(eq(s.trackedVideos.videoId, videoId));
  return !!t.thumbHash;
}

export function thumbFilePath(videoId: string, file: string) {
  if (!/^[\w-]{11}$/.test(videoId) || !/^\d+\.jpg$/.test(file)) return null;
  const p = path.join(THUMBS_DIR, videoId, file);
  return fs.existsSync(p) ? p : null;
}

export interface VideoDetail {
  video: Video;
  extra: VideoExtra;
  channel?: { id: string; title: string; thumbnail: string; handle?: string; subscribers: number };
  metrics: {
    ageDays: number;
    viewsPerDay: number;
    engagement: number;
    likeRate: number;
    commentRate: number;
    score?: number; // × sobre los vídeos vecinos del canal
    baseline?: number;
    viewsPerSub?: number;
    rank?: number; // puesto por vistas dentro del canal
    channelVideos?: number;
    channelMedian?: number;
  };
  history: { at: string; views: number }[];
  daily: { date: string; gained: number }[];
  changes: { id: string; at: string; field: string; oldValue: string | null; newValue: string | null }[];
  tracking: { since: string; thumbFile?: string };
  similar: Pick<ScoredVideo, 'id' | 'title' | 'thumbnail' | 'views' | 'score' | 'publishedAt' | 'isShort' | 'duration'>[];
}

export async function videoDetail(id: string): Promise<VideoDetail> {
  // Seguimiento primero, para que el refresco de ahora ya cuente en el histórico
  await ensureTracked(id);
  const { video, extra } = await getVideoFull(id);
  await upsertVideos([{ ...video, description: video.description.slice(0, 500) }]);
  await checkThumbnail(id);

  const db = await getDb();
  const [t] = await db.select().from(s.trackedVideos).where(eq(s.trackedVideos.videoId, id));
  const ageDays = Math.max(0.04, (Date.now() - +new Date(video.publishedAt)) / 86400_000);
  const metrics: VideoDetail['metrics'] = {
    ageDays,
    viewsPerDay: video.views / Math.max(1, ageDays),
    engagement: video.views ? (video.likes + video.comments) / video.views : 0,
    likeRate: video.views ? video.likes / video.views : 0,
    commentRate: video.views ? video.comments / video.views : 0,
  };

  // Contexto en su canal (sale de la base de datos; la primera vez sincroniza el canal)
  let channel: VideoDetail['channel'];
  let similar: VideoDetail['similar'] = [];
  try {
    const a = await channelAnalysis(video.channelId, { limit: 400 });
    channel = { id: a.channel.id, title: a.channel.title, thumbnail: a.channel.thumbnail, handle: a.channel.handle, subscribers: a.channel.subscribers };
    const sv = a.videos.find((v) => v.id === id);
    const same = a.videos.filter((v) => v.isShort === video.isShort);
    metrics.channelMedian = median(same.map((v) => v.views));
    metrics.score = sv?.score ?? (metrics.channelMedian ? video.views / metrics.channelMedian : undefined);
    metrics.baseline = sv?.baseline ?? metrics.channelMedian;
    metrics.viewsPerSub = a.channel.subscribers ? video.views / a.channel.subscribers : undefined;
    const all = await channelVideos(video.channelId);
    metrics.channelVideos = all.length;
    metrics.rank = [...all].sort((x, y) => y.views - x.views).findIndex((v) => v.id === id) + 1 || undefined;
    // Vídeos del mismo canal que comparten temas con este título
    const terms = new Set(tokenize(video.title));
    similar = a.videos
      .filter((v) => v.id !== id)
      .map((v) => ({ v, n: tokenize(v.title).filter((x) => terms.has(x)).length }))
      .filter((x) => x.n >= 1)
      .sort((x, y) => y.n - x.n || y.v.views - x.v.views)
      .slice(0, 6)
      .map(({ v }) => ({ id: v.id, title: v.title, thumbnail: v.thumbnail, views: v.views, score: v.score, publishedAt: v.publishedAt, isShort: v.isShort, duration: v.duration }));
  } catch {
    const ch = await getChannelRow(video.channelId);
    if (ch) channel = { id: ch.id, title: ch.title, thumbnail: ch.thumbnail, handle: ch.handle ?? undefined, subscribers: ch.subscribers };
  }

  // Histórico de vistas y ganancia por día (último dato de cada día)
  const history = await videoHistory(id);
  const lastPerDay = new Map<string, number>();
  for (const h of history) lastPerDay.set(h.at.slice(0, 10), h.views);
  const days = [...lastPerDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const daily = days.slice(1).map(([date, v], i) => ({ date, gained: Math.max(0, v - days[i][1]) }));

  return {
    video,
    extra,
    channel,
    metrics,
    history,
    daily,
    changes: await videoChangesOf(id),
    tracking: { since: t!.since.toISOString(), thumbFile: t!.thumbFile ?? undefined },
    similar,
  };
}

/** Resumen de los comentarios con Claude: qué gusta, críticas, preguntas e ideas de vídeo. */
export async function commentsInsight(videoId: string) {
  const { disabled, comments } = await getComments(videoId, 'relevance', 100);
  if (disabled || !comments.length) throw new Error('Este vídeo no tiene comentarios disponibles.');
  const [v] = await (await getDb()).select({ title: s.videos.title }).from(s.videos).where(eq(s.videos.id, videoId));
  const r = await askClaude(
    `Vídeo de YouTube: «${v?.title ?? videoId}».\nComentarios más relevantes (likes entre corchetes):\n${comments.map((c) => `- [${c.likes}] ${c.text.replace(/\s+/g, ' ').slice(0, 300)}`).join('\n')}

Analiza lo que dice la audiencia. Devuelve SOLO un JSON:
{"resumen": "2-3 frases", "gusta": ["3-5 cosas que más valoran"], "critica": ["2-4 críticas o quejas"], "preguntas": ["3-5 dudas o preguntas que se repiten"], "ideas": ["4-6 ideas de vídeos que la audiencia pide o que saldrían de estos comentarios, como títulos"], "sentimiento": "positivo | mixto | negativo"}`,
    { system: 'Eres analista de audiencias de YouTube. Respondes en español, concreto, solo con JSON válido.', timeoutMs: 180_000 },
  );
  return { ...parseJsonReply<Record<string, any>>(r.text), analyzed: comments.length, totalComments: num(comments.length) };
}

/** Refresca los vídeos en seguimiento (lo usa el vigilante). */
export async function refreshTracked(maxAgeH = 3) {
  const db = await getDb();
  const rows = await db.select().from(s.trackedVideos);
  const due = rows.filter((r) => !r.lastChecked || Date.now() - r.lastChecked.getTime() > maxAgeH * 3600_000).map((r) => r.videoId);
  if (!due.length) return 0;
  const { getVideos } = await import('./youtube');
  await upsertVideos(await getVideos(due));
  for (const id of due) await checkThumbnail(id);
  return due.length;
}
