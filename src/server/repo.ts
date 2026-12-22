// Acceso a datos de canales, vídeos, paneles y búsquedas de nicho en Postgres.
import { and, desc, eq, gte, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import type { Board, Channel, ChannelSnapshot, Video } from '@/lib/types';
import { getDb, schema as s } from './db';
import { uid } from './store';
import { deepWellFormed } from '@/lib/text';

const DAY = 86400_000;
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : undefined);

// ---------- Canales
export type ChannelRow = typeof s.channels.$inferSelect;

export function rowToChannel(r: ChannelRow): Channel {
  return {
    id: r.id,
    title: r.title,
    handle: r.handle ?? undefined,
    description: r.description,
    thumbnail: r.thumbnail,
    banner: r.banner ?? undefined,
    country: r.country ?? undefined,
    publishedAt: r.publishedAt.toISOString(),
    subscribers: r.subscribers,
    hiddenSubscribers: r.hiddenSubscribers,
    views: r.views,
    videoCount: r.videoCount,
    uploadsPlaylist: r.uploadsPlaylist,
    topics: r.topics,
    keywords: r.keywords ?? undefined,
  };
}

export async function getChannelRow(id: string) {
  const db = await getDb();
  const [r] = await db.select().from(s.channels).where(eq(s.channels.id, id));
  return r;
}

export async function getChannelRows(ids: string[]) {
  if (!ids.length) return [];
  const db = await getDb();
  return db.select().from(s.channels).where(inArray(s.channels.id, ids));
}

/** Inserta o actualiza datos públicos del canal (no toca el estado de sincronización). */
export async function upsertChannels(list: Channel[]) {
  if (!list.length) return;
  list = deepWellFormed(list);
  const db = await getDb();
  const now = new Date();
  for (const c of list) {
    const values = {
      id: c.id,
      title: c.title,
      handle: c.handle ?? null,
      description: c.description,
      thumbnail: c.thumbnail,
      banner: c.banner ?? null,
      country: c.country ?? null,
      publishedAt: new Date(c.publishedAt),
      subscribers: c.subscribers,
      hiddenSubscribers: c.hiddenSubscribers,
      views: c.views,
      videoCount: c.videoCount,
      uploadsPlaylist: c.uploadsPlaylist,
      topics: c.topics,
      keywords: c.keywords ?? null,
      statsUpdatedAt: now,
    };
    const { id, ...set } = values;
    await db.insert(s.channels).values(values).onConflictDoUpdate({ target: s.channels.id, set });
  }
  await addChannelSnapshots(list);
}

export async function updateChannelSync(id: string, patch: Partial<Pick<ChannelRow, 'videosSyncedAt' | 'backfillToken' | 'backfillDone' | 'lastViewedAt'>>) {
  const db = await getDb();
  await db.update(s.channels).set(patch).where(eq(s.channels.id, id));
}

export async function recentChannels(limit = 20) {
  const db = await getDb();
  const rows = await db
    .select({ id: s.channels.id, title: s.channels.title, thumbnail: s.channels.thumbnail, at: s.channels.lastViewedAt, favoritedAt: s.channels.favoritedAt })
    .from(s.channels)
    .where(isNotNull(s.channels.lastViewedAt))
    .orderBy(desc(s.channels.lastViewedAt))
    .limit(limit);
  return rows.map(({ favoritedAt, ...r }) => ({ ...r, at: iso(r.at)!, favorite: !!favoritedAt }));
}

// ---------- Canales favoritos
export async function setFavorite(id: string, favorite: boolean) {
  const db = await getDb();
  await db.update(s.channels).set({ favoritedAt: favorite ? new Date() : null }).where(eq(s.channels.id, id));
}

export async function favoriteChannelRows() {
  const db = await getDb();
  return db.select().from(s.channels).where(isNotNull(s.channels.favoritedAt)).orderBy(desc(s.channels.favoritedAt));
}

// ---------- Snapshots de canal (crecimiento real entre visitas)
async function addChannelSnapshots(list: Channel[]) {
  const db = await getDb();
  for (const c of list) {
    const [last] = await db.select().from(s.channelSnapshots).where(eq(s.channelSnapshots.channelId, c.id)).orderBy(desc(s.channelSnapshots.at)).limit(1);
    const row = { channelId: c.id, at: new Date(), subscribers: c.subscribers, views: c.views, videoCount: c.videoCount };
    // Máximo un snapshot cada 6 h por canal: si el último es reciente, lo reemplazamos
    if (last && Date.now() - last.at.getTime() < 6 * 3600_000)
      await db.delete(s.channelSnapshots).where(and(eq(s.channelSnapshots.channelId, c.id), eq(s.channelSnapshots.at, last.at)));
    await db.insert(s.channelSnapshots).values(row).onConflictDoNothing();
  }
}

export async function growthReference(channelId: string): Promise<ChannelSnapshot | undefined> {
  const db = await getDb();
  const [r] = await db
    .select()
    .from(s.channelSnapshots)
    .where(and(eq(s.channelSnapshots.channelId, channelId), lt(s.channelSnapshots.at, new Date(Date.now() - DAY))))
    .orderBy(desc(s.channelSnapshots.at))
    .limit(1);
  return r ? { channelId, at: r.at.toISOString(), subscribers: r.subscribers, views: r.views, videoCount: r.videoCount } : undefined;
}

/** Primer snapshot guardado desde una fecha (para medir el crecimiento de un periodo). */
export async function firstSnapshotSince(channelId: string, since: Date): Promise<ChannelSnapshot | undefined> {
  const db = await getDb();
  const [r] = await db
    .select()
    .from(s.channelSnapshots)
    .where(and(eq(s.channelSnapshots.channelId, channelId), gte(s.channelSnapshots.at, since)))
    .orderBy(s.channelSnapshots.at)
    .limit(1);
  return r ? { channelId, at: r.at.toISOString(), subscribers: r.subscribers, views: r.views, videoCount: r.videoCount } : undefined;
}

// ---------- Vídeos
export type VideoRow = typeof s.videos.$inferSelect;

function rowToVideo(r: VideoRow): Video {
  return {
    id: r.id,
    channelId: r.channelId,
    channelTitle: r.channelTitle,
    title: r.title,
    description: r.description,
    publishedAt: r.publishedAt.toISOString(),
    thumbnail: r.thumbnail,
    duration: r.duration,
    views: r.views,
    likes: r.likes,
    comments: r.comments,
    tags: r.tags,
    categoryId: r.categoryId ?? undefined,
    language: r.language ?? undefined,
    isShort: r.isShort,
    firstSeenAt: r.firstSeenAt.toISOString(),
    statsUpdatedAt: r.statsUpdatedAt.toISOString(),
  };
}

export async function knownShorts(ids: string[]): Promise<Map<string, boolean>> {
  if (!ids.length) return new Map();
  const db = await getDb();
  const rows = await db.select({ id: s.videos.id, isShort: s.videos.isShort }).from(s.videos).where(inArray(s.videos.id, ids));
  return new Map(rows.map((r) => [r.id, r.isShort]));
}

export async function existingVideoIds(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const db = await getDb();
  const rows = await db.select({ id: s.videos.id }).from(s.videos).where(inArray(s.videos.id, ids));
  return new Set(rows.map((r) => r.id));
}

export async function upsertVideos(list: Video[]) {
  if (!list.length) return;
  list = deepWellFormed(list);
  const db = await getDb();
  const now = new Date();
  await detectChanges(list, now);
  for (let i = 0; i < list.length; i += 200) {
    const batch = list.slice(i, i + 200).map((v) => ({
      id: v.id,
      channelId: v.channelId,
      channelTitle: v.channelTitle ?? '',
      title: v.title,
      description: v.description,
      publishedAt: new Date(v.publishedAt),
      thumbnail: v.thumbnail,
      duration: v.duration,
      views: v.views,
      likes: v.likes,
      comments: v.comments,
      tags: v.tags,
      categoryId: v.categoryId ?? null,
      language: v.language ?? null,
      isShort: v.isShort,
      statsUpdatedAt: now,
    }));
    await db
      .insert(s.videos)
      .values(batch)
      .onConflictDoUpdate({
        target: s.videos.id,
        set: {
          channelTitle: sql`excluded.channel_title`,
          title: sql`excluded.title`,
          description: sql`excluded.description`,
          thumbnail: sql`excluded.thumbnail`,
          duration: sql`excluded.duration`,
          views: sql`excluded.views`,
          likes: sql`excluded.likes`,
          comments: sql`excluded.comments`,
          tags: sql`excluded.tags`,
          isShort: sql`excluded.is_short`,
          statsUpdatedAt: sql`excluded.stats_updated_at`,
        },
      });
  }
  // Histórico de vistas: vídeos del último mes y los que sigues
  const tracked = await trackedIds(list.map((v) => v.id));
  const recent = list.filter((v) => tracked.has(v.id) || Date.now() - +new Date(v.publishedAt) < 30 * DAY);
  if (recent.length)
    await db
      .insert(s.videoSnapshots)
      .values(recent.map((v) => ({ videoId: v.id, at: now, views: v.views })))
      .onConflictDoNothing();
}

/** Compara con lo guardado y apunta cambios de título, descripción y tags. */
async function detectChanges(list: Video[], now: Date) {
  const db = await getDb();
  const changes: (typeof s.videoChanges.$inferInsert)[] = [];
  for (let i = 0; i < list.length; i += 500) {
    const batch = list.slice(i, i + 500);
    const old = new Map(
      (await db.select({ id: s.videos.id, title: s.videos.title, description: s.videos.description, tags: s.videos.tags }).from(s.videos).where(inArray(s.videos.id, batch.map((v) => v.id)))).map((r) => [r.id, r]),
    );
    for (const v of batch) {
      const o = old.get(v.id);
      if (!o) continue;
      if (o.title !== v.title) changes.push({ id: uid(), videoId: v.id, at: now, field: 'title', oldValue: o.title, newValue: v.title });
      if (o.description && v.description && o.description.trim() !== v.description.trim()) changes.push({ id: uid(), videoId: v.id, at: now, field: 'description', oldValue: o.description, newValue: v.description });
      const ot = JSON.stringify([...(o.tags ?? [])].sort());
      const nt = JSON.stringify([...(v.tags ?? [])].sort());
      if ((o.tags?.length || v.tags?.length) && ot !== nt) changes.push({ id: uid(), videoId: v.id, at: now, field: 'tags', oldValue: (o.tags ?? []).join(', '), newValue: (v.tags ?? []).join(', ') });
    }
  }
  if (changes.length) await db.insert(s.videoChanges).values(changes);
}

export async function trackedIds(ids?: string[]): Promise<Set<string>> {
  const db = await getDb();
  const q = db.select({ id: s.trackedVideos.videoId }).from(s.trackedVideos);
  const rows = ids ? (ids.length ? await q.where(inArray(s.trackedVideos.videoId, ids)) : []) : await q;
  return new Set(rows.map((r) => r.id));
}

export async function getVideoRow(id: string) {
  const db = await getDb();
  const [r] = await db.select().from(s.videos).where(eq(s.videos.id, id));
  return r ? rowToVideo(r) : undefined;
}

export async function videoChangesOf(id: string) {
  const db = await getDb();
  return (await db.select().from(s.videoChanges).where(eq(s.videoChanges.videoId, id)).orderBy(desc(s.videoChanges.at))).map((r) => ({ ...r, at: r.at.toISOString() }));
}

export async function addVideoChange(videoId: string, field: string, oldValue: string | null, newValue: string | null) {
  const db = await getDb();
  await db.insert(s.videoChanges).values({ id: uid(), videoId, field, oldValue, newValue });
}

export async function channelVideos(channelId: string, limit?: number): Promise<Video[]> {
  const db = await getDb();
  const q = db.select().from(s.videos).where(eq(s.videos.channelId, channelId)).orderBy(desc(s.videos.publishedAt));
  const rows = limit ? await q.limit(limit) : await q;
  return rows.map(rowToVideo);
}

export async function countChannelVideos(channelId: string) {
  const db = await getDb();
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(s.videos).where(eq(s.videos.channelId, channelId));
  return Number(r.n);
}

/** Vídeos cuyas estadísticas llevan más de `maxAgeMs` sin actualizarse (los más recientes primero). */
export async function staleVideoIds(channelId: string, maxAgeMs: number, limit: number) {
  const db = await getDb();
  const rows = await db
    .select({ id: s.videos.id })
    .from(s.videos)
    .where(and(eq(s.videos.channelId, channelId), lt(s.videos.statsUpdatedAt, new Date(Date.now() - maxAgeMs))))
    .orderBy(desc(s.videos.publishedAt))
    .limit(limit);
  return rows.map((r) => r.id);
}

/** Vídeos detectados recientemente en canales que vigilas (paneles). */
export async function latestNewVideos(channelIds: string[], sinceDays = 7, limit = 30) {
  if (!channelIds.length) return [];
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.videos)
    .where(and(inArray(s.videos.channelId, channelIds), gte(s.videos.publishedAt, new Date(Date.now() - sinceDays * DAY))))
    .orderBy(desc(s.videos.publishedAt))
    .limit(limit);
  return rows.map(rowToVideo);
}

export async function videoHistory(videoId: string) {
  const db = await getDb();
  const rows = await db.select().from(s.videoSnapshots).where(eq(s.videoSnapshots.videoId, videoId)).orderBy(s.videoSnapshots.at);
  return rows.map((r) => ({ at: r.at.toISOString(), views: r.views }));
}

// ---------- Paneles
type BoardRow = typeof s.boards.$inferSelect;
function rowToBoard(r: BoardRow): Board {
  return {
    id: r.id,
    projectId: r.projectId ?? undefined,
    name: r.name,
    description: r.description ?? undefined,
    targetChannelId: r.targetChannelId ?? undefined,
    nodes: r.nodes as Board['nodes'],
    edges: r.edges as Board['edges'],
    viewport: (r.viewport as Board['viewport']) ?? undefined,
    analysis: (r.analysis as Board['analysis']) ?? undefined,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function listBoards(): Promise<Board[]> {
  const db = await getDb();
  return (await db.select().from(s.boards).orderBy(desc(s.boards.updatedAt))).map(rowToBoard);
}
export async function findBoard(id: string): Promise<Board | undefined> {
  const db = await getDb();
  const [r] = await db.select().from(s.boards).where(eq(s.boards.id, id));
  return r ? rowToBoard(r) : undefined;
}
export async function createBoard(name: string, description?: string, projectId?: string): Promise<Board> {
  const db = await getDb();
  const [r] = await db.insert(s.boards).values({ id: uid(), name, description, projectId: projectId ?? null }).returning();
  return rowToBoard(r);
}
export async function saveBoard(id: string, patch: Partial<Board>): Promise<Board | undefined> {
  const db = await getDb();
  patch = deepWellFormed(patch);
  const set: Partial<BoardRow> = { updatedAt: new Date() };
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.projectId !== undefined) set.projectId = patch.projectId || null;
  if (patch.description !== undefined) set.description = patch.description;
  if (patch.targetChannelId !== undefined) set.targetChannelId = patch.targetChannelId;
  if (patch.nodes !== undefined) set.nodes = patch.nodes;
  if (patch.edges !== undefined) set.edges = patch.edges;
  if (patch.viewport !== undefined) set.viewport = patch.viewport;
  if (patch.analysis !== undefined) set.analysis = patch.analysis;
  const [r] = await db.update(s.boards).set(set).where(eq(s.boards.id, id)).returning();
  return r ? rowToBoard(r) : undefined;
}
export async function deleteBoard(id: string) {
  const db = await getDb();
  await db.delete(s.boards).where(eq(s.boards.id, id));
}

/** Canales que vigila el monitor: los de tus proyectos, paneles y favoritos. */
export async function trackedChannelIds(): Promise<string[]> {
  const ids = new Set<string>();
  // Canales de tus proyectos
  const db = await getDb();
  for (const p of await db.select({ channelId: s.projects.channelId }).from(s.projects)) if (p.channelId) ids.add(p.channelId);
  for (const b of await listBoards()) for (const n of b.nodes) if (n.type === 'channel' && n.data?.channelId) ids.add(n.data.channelId);
  // Canales favoritos
  for (const c of await db.select({ id: s.channels.id }).from(s.channels).where(isNotNull(s.channels.favoritedAt))) ids.add(c.id);
  return [...ids];
}

// ---------- Búsquedas de nicho
export type NicheRow = typeof s.nicheSearches.$inferSelect;

export async function findNicheSearch(paramsKey: string, maxAgeMs: number) {
  const db = await getDb();
  const [r] = await db
    .select()
    .from(s.nicheSearches)
    .where(and(eq(s.nicheSearches.paramsKey, paramsKey), gte(s.nicheSearches.createdAt, new Date(Date.now() - maxAgeMs))))
    .orderBy(desc(s.nicheSearches.createdAt))
    .limit(1);
  return r;
}
export async function getNicheSearch(id: string) {
  const db = await getDb();
  const [r] = await db.select().from(s.nicheSearches).where(eq(s.nicheSearches.id, id));
  return r;
}
export async function insertNicheSearch(row: Omit<typeof s.nicheSearches.$inferInsert, 'id'>) {
  const db = await getDb();
  const [r] = await db.insert(s.nicheSearches).values({ ...deepWellFormed(row), id: uid() }).returning();
  return r;
}
export async function listNicheSearches(opts: { saved?: boolean; limit?: number } = {}) {
  const db = await getDb();
  const q = db
    .select({
      id: s.nicheSearches.id,
      q: s.nicheSearches.q,
      params: s.nicheSearches.params,
      score: s.nicheSearches.score,
      medianViews: s.nicheSearches.medianViews,
      verdict: s.nicheSearches.verdict,
      saved: s.nicheSearches.saved,
      createdAt: s.nicheSearches.createdAt,
    })
    .from(s.nicheSearches)
    .where(opts.saved ? eq(s.nicheSearches.saved, true) : undefined)
    .orderBy(desc(s.nicheSearches.createdAt))
    .limit(opts.limit ?? 50);
  return (await q).map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}
export async function setNicheSaved(id: string, saved: boolean) {
  const db = await getDb();
  await db.update(s.nicheSearches).set({ saved }).where(eq(s.nicheSearches.id, id));
}
export async function deleteNicheSearch(id: string) {
  const db = await getDb();
  await db.delete(s.nicheSearches).where(eq(s.nicheSearches.id, id));
}
