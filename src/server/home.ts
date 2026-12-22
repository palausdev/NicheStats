// Inicio: resumen de los canales vinculados a tus proyectos en los últimos 7, 28 o 90 días.
// Todo sale de Postgres. Solo se sincroniza lo que esté caducado (estadísticas cada 6 h, vídeos nuevos por RSS),
// igual que al abrir un canal, así que normalmente no gasta cuota.
import type { HomeChannel, HomeSummary } from '@/lib/types';
import { median, scoreVideos } from './analysis';
import { channelVideos, firstSnapshotSince, getChannelRow, rowToChannel } from './repo';
import { listProjects } from './projects';
import { quotaToday } from './store';
import { syncChannel } from './sync';

const DAY = 86400_000;
export const HOME_PERIODS = [7, 28, 90] as const;

const month = (d: Date) => d.toLocaleDateString('es', { month: 'short' }).replace('.', '');
const dayLabel = (d: Date) => `${d.toLocaleDateString('es', { weekday: 'short' }).replace('.', '')} ${d.getDate()}`;
function rangeLabel(a: Date, b: Date) {
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${month(b)}` : `${a.getDate()} ${month(a)} – ${b.getDate()} ${month(b)}`;
}

export async function homeSummary(daysIn: number): Promise<HomeSummary> {
  const days = (HOME_PERIODS as readonly number[]).includes(daysIn) ? daysIn : 28;
  const before = await quotaToday();

  // Canales tuyos = los vinculados a algún proyecto (el color es el del primer proyecto que lo usa)
  const colors = new Map<string, string>();
  for (const p of await listProjects()) if (p.channelId && !colors.has(p.channelId)) colors.set(p.channelId, p.color);

  // El periodo termina hoy (incluido) y empieza `days` días antes, a medianoche
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today.getTime() - (days - 1) * DAY);
  const end = new Date(today.getTime() + DAY);
  const size = days === 7 ? 1 : 7;
  const nBuckets = Math.ceil(days / size);
  const bucketStart = (i: number) => new Date(end.getTime() - (nBuckets - i) * size * DAY);
  const buckets: HomeSummary['buckets'] = Array.from({ length: nBuckets }, (_, i) => {
    const a = bucketStart(i);
    const b = new Date(a.getTime() + (size - 1) * DAY);
    return { label: size === 1 ? dayLabel(a) : rangeLabel(a, b) };
  });

  const channels: HomeChannel[] = [];
  for (const [id, color] of colors) {
    // Si falla la sincronización (sin clave, sin cuota…), seguimos con lo guardado
    await syncChannel(id).catch(() => undefined);
    const row = await getChannelRow(id);
    if (!row) continue;
    const ch = rowToChannel(row);
    const scored = scoreVideos(await channelVideos(id));
    const inPeriod = scored.filter((v) => +new Date(v.publishedAt) >= +start).sort((a, b) => +new Date(a.publishedAt) - +new Date(b.publishedAt));
    const best = [...inPeriod].sort((a, b) => b.views - a.views)[0];
    const snap = await firstSnapshotSince(id, start);

    for (const v of inPeriod) {
      const i = Math.floor((+new Date(v.publishedAt) - +bucketStart(0)) / (size * DAY));
      const b = buckets[Math.min(nBuckets - 1, Math.max(0, i))];
      b[id] = ((b[id] as number) ?? 0) + v.views;
    }

    channels.push({
      id,
      title: ch.title,
      handle: ch.handle,
      thumbnail: ch.thumbnail,
      color,
      subscribers: ch.subscribers,
      views: ch.views,
      videoCount: ch.videoCount,
      // Solo hay crecimiento si el primer snapshot del periodo es anterior a la foto actual
      subsGained: snap && Date.now() - +new Date(snap.at) > 3600_000 ? ch.subscribers - snap.subscribers : undefined,
      growthSince: snap?.at,
      periodViews: inPeriod.reduce((n, v) => n + v.views, 0),
      periodVideos: inPeriod.length,
      medianViews: median(inPeriod.map((v) => v.views)),
      outliers: inPeriod.filter((v) => v.score >= 2).length,
      lastUploadAt: scored[0]?.publishedAt,
      best: best && { id: best.id, title: best.title, views: best.views, score: best.score, publishedAt: best.publishedAt },
      spark: inPeriod.map((v) => ({ id: v.id, views: v.views, outlier: v.score >= 2 })),
      statsUpdatedAt: row.statsUpdatedAt?.toISOString(),
    });
  }

  for (const b of buckets) for (const c of channels) b[c.id] ??= 0;

  return {
    days,
    from: start.toISOString(),
    to: today.toISOString(),
    channels,
    totals: {
      periodViews: channels.reduce((n, c) => n + c.periodViews, 0),
      periodVideos: channels.reduce((n, c) => n + c.periodVideos, 0),
      subscribers: channels.reduce((n, c) => n + c.subscribers, 0),
      outliers: channels.reduce((n, c) => n + c.outliers, 0),
    },
    buckets,
    quotaUsed: (await quotaToday()) - before,
  };
}
