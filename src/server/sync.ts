// Sincronización de canales con la base de datos:
//  1. Primera visita: datos del canal + últimos 200 vídeos al momento; el resto del historial en segundo plano.
//  2. Visitas siguientes: todo sale de Postgres. Cada 20 min como mucho se comprueban vídeos nuevos
//     (feed RSS gratis) y se refrescan las estadísticas de los vídeos recientes.
//  3. Un vigilante en segundo plano revisa cada 30 min los canales de tus paneles.
import { getChannel, getChannels, getUploadIds, getVideos, rssLatest, resolveChannelId } from './youtube';
import {
  channelVideos,
  countChannelVideos,
  existingVideoIds,
  getChannelRow,
  getChannelRows,
  staleVideoIds,
  trackedChannelIds,
  updateChannelSync,
  upsertChannels,
  upsertVideos,
  type ChannelRow,
} from './repo';
import { quotaToday } from './store';
import { getDb, schema as s } from './db';
import { and, eq, gte, lt } from 'drizzle-orm';

const MIN = 60_000;
const H = 60 * MIN;
const DAY = 24 * H;
const INITIAL_PAGES = 4; // 200 vídeos
const stale = (d: Date | null | undefined, ms: number) => !d || Date.now() - d.getTime() > ms;

// Estado compartido aunque Vite recargue módulos
const g = globalThis as unknown as {
  __nfLocks?: Map<string, Promise<unknown>>;
  __nfBackfill?: Map<string, { loaded: number; error?: string }>;
  __nfMonitor?: NodeJS.Timeout;
};
const locks = (g.__nfLocks ??= new Map());
const backfills = (g.__nfBackfill ??= new Map());

function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(key, next);
  next.finally(() => locks.get(key) === next && locks.delete(key)).catch(() => {});
  return next;
}

export interface SyncResult {
  row: ChannelRow;
  newVideos: number;
  quotaUsed: number;
  fromDb: boolean;
}

export async function resolveId(input: string) {
  const m = input.trim().match(/^(UC[\w-]{22})$/);
  return m ? m[1] : resolveChannelId(input);
}

export function syncChannel(id: string, opts: { force?: boolean; view?: boolean } = {}): Promise<SyncResult> {
  return withLock(id, async () => {
    const before = await quotaToday();
    let row = await getChannelRow(id);
    let fromDb = true;

    // 1) Estadísticas del canal (1 unidad) si no las tenemos o tienen más de 6 h
    if (!row || opts.force || stale(row.statsUpdatedAt, 6 * H)) {
      await upsertChannels([await getChannel(id)]);
      row = (await getChannelRow(id))!;
      fromDb = false;
    }

    // 2) Vídeos
    let newVideos = 0;
    if (!row.videosSyncedAt) {
      const { ids, next } = await getUploadIds(row.uploadsPlaylist, INITIAL_PAGES);
      await upsertVideos(await getVideos(ids));
      await updateChannelSync(id, { videosSyncedAt: new Date(), backfillToken: next ?? null, backfillDone: !next });
      fromDb = false;
    } else if (opts.force || stale(row.videosSyncedAt, 20 * MIN)) {
      newVideos = await checkNewVideos(row);
      await refreshStats(id);
      await updateChannelSync(id, { videosSyncedAt: new Date() });
      fromDb = false;
    }

    if (opts.view) await updateChannelSync(id, { lastViewedAt: new Date() });
    row = (await getChannelRow(id))!;
    if (!row.backfillDone && row.backfillToken) startBackfill(id);
    return { row, newVideos, quotaUsed: (await quotaToday()) - before, fromDb };
  });
}

/** Detecta vídeos nuevos. Usa el RSS (gratis); si falla, la primera página de subidas (1 unidad). */
async function checkNewVideos(row: ChannelRow): Promise<number> {
  const rss = await rssLatest(row.id);
  const candidates = rss ? rss.map((r) => r.id) : (await getUploadIds(row.uploadsPlaylist, 1)).ids;
  const known = await existingVideoIds(candidates);
  const missing = candidates.filter((id) => !known.has(id));
  if (missing.length) await upsertVideos(await getVideos(missing));
  return missing.length;
}

/** Refresca vistas: vídeos del último mes cada 3 h y, poco a poco, los antiguos cada 7 días. */
async function refreshStats(channelId: string) {
  const db = await getDb();
  const recent = await db
    .select({ id: s.videos.id })
    .from(s.videos)
    .where(and(eq(s.videos.channelId, channelId), gte(s.videos.publishedAt, new Date(Date.now() - 30 * DAY)), lt(s.videos.statsUpdatedAt, new Date(Date.now() - 3 * H))));
  const old = await staleVideoIds(channelId, 7 * DAY, 250);
  const ids = [...new Set([...recent.map((r) => r.id), ...old])];
  if (ids.length) await upsertVideos(await getVideos(ids));
}

// ---------- Historial completo en segundo plano
export function backfillStatus(id: string) {
  return backfills.get(id);
}

export function startBackfill(id: string) {
  if (backfills.has(id)) return;
  backfills.set(id, { loaded: 0 });
  (async () => {
    try {
      for (;;) {
        const row = await getChannelRow(id);
        if (!row?.backfillToken || row.backfillDone) break;
        const { ids, next } = await getUploadIds(row.uploadsPlaylist, 4, row.backfillToken);
        const known = await existingVideoIds(ids);
        const missing = ids.filter((v) => !known.has(v));
        if (missing.length) await upsertVideos(await getVideos(missing));
        await updateChannelSync(id, { backfillToken: next ?? null, backfillDone: !next });
        backfills.get(id)!.loaded = await countChannelVideos(id);
        if (!next) break;
      }
    } catch (e) {
      console.error('[sync] historial de', id, 'interrumpido:', (e as Error).message);
    } finally {
      backfills.delete(id);
    }
  })();
}

// ---------- Vigilante de canales de los paneles
export function ensureMonitor() {
  if (g.__nfMonitor) return;
  // Servidores de prueba (p. ej. un worktree): sin vigilante para no gastar cuota por duplicado
  if (process.env.NF_NO_MONITOR === '1') return;
  const tick = async () => {
    try {
      const ids = await trackedChannelIds();
      if (!ids.length) return;
      // Estadísticas de canal: 1 unidad por cada 50 canales, como mucho cada 6 h
      const rows = await getChannelRows(ids);
      const staleIds = rows.filter((r) => stale(r.statsUpdatedAt, 6 * H)).map((r) => r.id);
      if (staleIds.length) await upsertChannels(await getChannels(staleIds));
      // Canales del panel que aún no están en la base de datos: primera descarga
      const known = new Set(rows.map((r) => r.id));
      for (const id of ids.filter((x) => !known.has(x))) await syncChannel(id);
      // Vídeos nuevos por RSS (gratis); solo se paga 1 unidad si hay vídeos nuevos
      let found = 0;
      for (const r of await getChannelRows(ids)) {
        if (!r.videosSyncedAt) {
          // Canal del panel que aún no tiene vídeos guardados: primera descarga (≈9 unidades)
          await syncChannel(r.id);
          continue;
        }
        found += await checkNewVideos(r);
        await updateChannelSync(r.id, { videosSyncedAt: new Date() });
      }
      if (found) console.log(`[monitor] ${found} vídeo(s) nuevo(s) en tus canales vigilados`);
      // Vistas de los vídeos de las 2 últimas semanas de tus canales (para sus gráficas por días)
      for (const id of ids) {
        const fresh = (await channelVideos(id, 30)).filter((v) => Date.now() - +new Date(v.publishedAt) < 14 * DAY && (!v.statsUpdatedAt || Date.now() - +new Date(v.statsUpdatedAt) > 3 * H)).map((v) => v.id);
        if (fresh.length) await upsertVideos(await getVideos(fresh));
      }
      // Vídeos que sigues desde su ficha: vistas y cambios de título/miniatura
      const { refreshTracked } = await import('./videoDetail');
      const n = await refreshTracked(3);
      if (n) console.log(`[monitor] ${n} vídeo(s) en seguimiento actualizados`);
      // Outliers del día del Niche Finder (una vez al día)
      const { ensureDailyFeed } = await import('./discover');
      await ensureDailyFeed();
    } catch (e) {
      console.error('[monitor]', (e as Error).message);
    }
  };
  g.__nfMonitor = setInterval(tick, 30 * MIN);
  setTimeout(tick, 15_000);
}
