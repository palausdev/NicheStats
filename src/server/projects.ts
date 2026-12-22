// Proyectos (tus canales) y su Kanban de contenido.
import { and, asc, desc, eq, isNotNull, sql } from 'drizzle-orm';
import type { ContentItem, ContentStatus, Project, ProjectSummary, ThumbnailStyle } from '@/lib/types';
import { CONTENT_COLUMNS } from '@/lib/types';
import { num } from '@/lib/format';
import { deepWellFormed } from '@/lib/text';
import { getDb, schema as s } from './db';
import { channelVideos, getChannelRow, getVideoRow, listBoards } from './repo';
import { getSetting, setSetting, uid } from './store';
import { askClaude, parseJsonReply } from './claude';
import { channelAnalysis } from './services';
import { resolveId, syncChannel } from './sync';
import { YTError } from './youtube';

type ProjectRow = typeof s.projects.$inferSelect;
type ItemRow = typeof s.contentItems.$inferSelect;

const toProject = (r: ProjectRow): Project => ({
  id: r.id,
  name: r.name,
  description: r.description ?? undefined,
  niche: r.niche ?? undefined,
  color: r.color,
  channelId: r.channelId ?? undefined,
  format: r.format as Project['format'],
  thumbnailStyles: (r.thumbnailStyles as ThumbnailStyle[]) ?? [],
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

const toItem = (r: ItemRow): ContentItem => ({
  id: r.id,
  projectId: r.projectId,
  title: r.title,
  angle: r.angle ?? undefined,
  thumbnail: r.thumbnail ?? undefined,
  formula: r.formula ?? undefined,
  format: r.format as ContentItem['format'],
  status: r.status as ContentStatus,
  position: r.position,
  scheduledAt: r.scheduledAt ?? undefined,
  publishedVideoId: r.publishedVideoId ?? undefined,
  notes: r.notes ?? undefined,
  inspiration: (r.inspiration as ContentItem['inspiration']) ?? [],
  source: r.source as ContentItem['source'],
  boardId: r.boardId ?? undefined,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

// ---------- Proyectos
export async function getProject(id: string): Promise<Project> {
  const db = await getDb();
  const [r] = await db.select().from(s.projects).where(eq(s.projects.id, id));
  if (!r) throw new YTError('Proyecto no encontrado', 404);
  return toProject(r);
}

async function summary(p: Project): Promise<ProjectSummary> {
  const db = await getDb();
  const counts = Object.fromEntries([...CONTENT_COLUMNS.map((c) => c.key), 'descartado'].map((k) => [k, 0])) as Record<ContentStatus, number>;
  for (const r of await db.select({ status: s.contentItems.status, n: sql<number>`count(*)` }).from(s.contentItems).where(eq(s.contentItems.projectId, p.id)).groupBy(s.contentItems.status))
    counts[r.status as ContentStatus] = Number(r.n);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [late] = await db
    .select({ n: sql<number>`count(*)` })
    .from(s.contentItems)
    .where(and(eq(s.contentItems.projectId, p.id), isNotNull(s.contentItems.scheduledAt), sql`${s.contentItems.scheduledAt} < ${today}`, sql`${s.contentItems.status} not in ('subido', 'descartado')`));
  const [next] = await db
    .select({ title: s.contentItems.title, scheduledAt: s.contentItems.scheduledAt, status: s.contentItems.status })
    .from(s.contentItems)
    .where(and(eq(s.contentItems.projectId, p.id), isNotNull(s.contentItems.scheduledAt), sql`${s.contentItems.scheduledAt} >= ${today}`, sql`${s.contentItems.status} not in ('subido', 'descartado')`))
    .orderBy(asc(s.contentItems.scheduledAt))
    .limit(1);
  const ch = p.channelId ? await getChannelRow(p.channelId) : undefined;
  return {
    ...p,
    channel: ch ? { id: ch.id, title: ch.title, thumbnail: ch.thumbnail, handle: ch.handle ?? undefined, subscribers: ch.subscribers, views: ch.views, videoCount: ch.videoCount } : undefined,
    counts,
    nextScheduled: next?.scheduledAt ? { title: next.title, scheduledAt: next.scheduledAt, status: next.status as ContentStatus } : undefined,
    boards: (await listBoards()).filter((b) => b.projectId === p.id).length,
    overdue: Number(late?.n ?? 0),
    lastVideoAt: p.channelId ? (await channelVideos(p.channelId, 1))[0]?.publishedAt : undefined,
  };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await getDb();
  const rows = await db.select().from(s.projects).orderBy(desc(s.projects.updatedAt));
  return Promise.all(rows.map((r) => summary(toProject(r))));
}

export async function projectSummary(id: string) {
  return summary(await getProject(id));
}

/** Vincula un canal (URL, @handle o ID) y lo sincroniza con la base de datos. */
async function linkChannel(input?: string | null): Promise<string | null> {
  if (!input?.trim()) return null;
  const id = await resolveId(input);
  await syncChannel(id, { view: true });
  return id;
}

export async function createProject(b: Partial<Project> & { channel?: string }): Promise<Project> {
  const db = await getDb();
  const channelId = await linkChannel(b.channel);
  let name = b.name?.trim();
  if (!name && channelId) name = (await getChannelRow(channelId))?.title;
  const [r] = await db
    .insert(s.projects)
    .values(deepWellFormed({ id: uid(), name: name || 'Nuevo proyecto', description: b.description, niche: b.niche, color: b.color ?? '#3987e5', channelId, format: b.format ?? 'long' }))
    .returning();
  return toProject(r);
}

export async function updateProject(id: string, b: Partial<Project> & { channel?: string | null }): Promise<Project> {
  const db = await getDb();
  const set: Partial<ProjectRow> = { updatedAt: new Date() };
  for (const k of ['name', 'description', 'niche', 'color', 'format'] as const) if (b[k] !== undefined) (set as any)[k] = b[k];
  if (b.thumbnailStyles !== undefined) set.thumbnailStyles = deepWellFormed(b.thumbnailStyles);
  if (b.channel !== undefined) set.channelId = await linkChannel(b.channel);
  const [r] = await db.update(s.projects).set(set).where(eq(s.projects.id, id)).returning();
  if (!r) throw new YTError('Proyecto no encontrado', 404);
  return toProject(r);
}

export async function deleteProject(id: string) {
  const db = await getDb();
  for (const it of await db.select({ id: s.contentItems.id }).from(s.contentItems).where(eq(s.contentItems.projectId, id))) await deleteItem(it.id);
  await db.delete(s.contentItems).where(eq(s.contentItems.projectId, id));
  await db.update(s.boards).set({ projectId: null }).where(eq(s.boards.projectId, id)); // los paneles se conservan
  await db.delete(s.projects).where(eq(s.projects.id, id));
}

// ---------- Kanban
export async function listItems(projectId: string): Promise<ContentItem[]> {
  const db = await getDb();
  return (await db.select().from(s.contentItems).where(eq(s.contentItems.projectId, projectId)).orderBy(asc(s.contentItems.position))).map(toItem);
}

async function nextPosition(projectId: string, status: string) {
  const db = await getDb();
  const [r] = await db
    .select({ max: sql<number>`coalesce(max(${s.contentItems.position}), 0)` })
    .from(s.contentItems)
    .where(and(eq(s.contentItems.projectId, projectId), eq(s.contentItems.status, status)));
  return Number(r.max) + 1000;
}

export async function addItems(projectId: string, list: Partial<ContentItem>[]): Promise<ContentItem[]> {
  await getProject(projectId);
  const db = await getDb();
  const out: ContentItem[] = [];
  for (const b of list) {
    if (!b.title?.trim()) continue;
    const status = b.status ?? 'idea';
    const [r] = await db
      .insert(s.contentItems)
      .values(
        deepWellFormed({
          id: uid(),
          projectId,
          title: b.title.trim(),
          angle: b.angle,
          thumbnail: b.thumbnail,
          formula: b.formula,
          format: b.format ?? 'long',
          status,
          position: b.position ?? (await nextPosition(projectId, status)),
          scheduledAt: b.scheduledAt,
          notes: b.notes,
          publishedVideoId: b.publishedVideoId,
          inspiration: b.inspiration ?? [],
          source: b.source ?? 'manual',
          boardId: b.boardId,
        }),
      )
      .returning();
    out.push(toItem(r));
  }
  await db.update(s.projects).set({ updatedAt: new Date() }).where(eq(s.projects.id, projectId));
  return out;
}

export async function updateItem(id: string, b: Partial<ContentItem>): Promise<ContentItem> {
  const db = await getDb();
  const set: Partial<ItemRow> = { updatedAt: new Date() };
  for (const k of ['title', 'angle', 'thumbnail', 'formula', 'format', 'status', 'position', 'notes', 'inspiration'] as const) if (b[k] !== undefined) (set as any)[k] = b[k];
  if (b.scheduledAt !== undefined) set.scheduledAt = b.scheduledAt || null;
  if (b.publishedVideoId !== undefined) set.publishedVideoId = parseVideoId(b.publishedVideoId) || null;
  const [r] = await db.update(s.contentItems).set(deepWellFormed(set)).where(eq(s.contentItems.id, id)).returning();
  if (!r) throw new YTError('Tarjeta no encontrada', 404);
  return toItem(r);
}

/** Mueve varias tarjetas a la vez (arrastrar y soltar). */
export async function moveItems(moves: { id: string; status?: ContentStatus; position?: number; scheduledAt?: string | null }[]) {
  const db = await getDb();
  for (const m of moves) {
    const set: Partial<ItemRow> = { updatedAt: new Date() };
    if (m.status) set.status = m.status;
    if (m.position != null) set.position = m.position;
    if (m.scheduledAt !== undefined) set.scheduledAt = m.scheduledAt;
    await db.update(s.contentItems).set(set).where(eq(s.contentItems.id, m.id));
  }
}

export async function deleteItem(id: string) {
  const db = await getDb();
  await db.delete(s.contentItems).where(eq(s.contentItems.id, id));
}

function parseVideoId(v?: string) {
  if (!v) return v;
  return v.match(/(?:v=|youtu\.be\/|shorts\/|live\/)([\w-]{11})/)?.[1] ?? (/^[\w-]{11}$/.test(v.trim()) ? v.trim() : v);
}

// ---------- Estilos de miniatura desde los paneles del proyecto
export async function importStylesFromBoards(projectId: string): Promise<Project> {
  const p = await getProject(projectId);
  const boards = (await listBoards()).filter((b) => b.projectId === projectId);
  const found: ThumbnailStyle[] = boards.flatMap((b) => b.nodes.filter((n) => n.type === 'formula').map((n) => ({ ...(n.data as ThumbnailStyle) })));
  const have = new Set(p.thumbnailStyles.map((x) => x.nombre.toLowerCase()));
  const merged = [...p.thumbnailStyles, ...found.filter((f) => f.nombre && !have.has(f.nombre.toLowerCase()) && have.add(f.nombre.toLowerCase()))];
  return updateProject(projectId, { thumbnailStyles: merged });
}

// ---------- Ideas con IA para el proyecto
export async function generateProjectIdeas(projectId: string, opts: { count?: number; extra?: string } = {}): Promise<ContentItem[]> {
  const p = await getProject(projectId);
  const count = Math.min(12, Math.max(3, opts.count ?? 6));
  const lines: string[] = [];
  lines.push(`Proyecto: ${p.name}${p.niche ? `\nDe qué va: ${p.niche}` : ''}\nFormato: ${p.format === 'shorts' ? 'Shorts' : p.format === 'both' ? 'vídeos largos y Shorts' : 'vídeos largos'}`);

  if (p.channelId) {
    const a = await channelAnalysis(p.channelId, { limit: 200 });
    lines.push(`\n## Mi canal: ${a.channel.title} (${num(a.channel.subscribers)} subs, mediana ${num(a.long.count ? a.long.medianViews : a.shorts.medianViews)} vistas)`);
    lines.push('Mis últimos vídeos:', ...a.videos.slice(0, 12).map((v) => `- ${v.title} — ${num(v.views)} (×${v.score.toFixed(1)})`));
    if (a.outliers.length) lines.push('Mis outliers:', ...a.outliers.slice(0, 8).map((v) => `- ${v.title} — ${num(v.views)} (×${v.score.toFixed(1)})`));
  }
  const boards = (await listBoards()).filter((b) => b.projectId === projectId);
  const compOutliers = boards.flatMap((b) => b.analysis?.topOutliers ?? []).sort((a, b) => b.score - a.score).slice(0, 15);
  if (compOutliers.length) lines.push('\n## Outliers de la competencia (de los paneles del proyecto)', ...compOutliers.map((v) => `- [${v.channelTitle}] ${v.title} — ${num(v.views)} (×${v.score.toFixed(1)})`));
  if (p.thumbnailStyles.length) lines.push('\n## Mis estilos de miniatura', ...p.thumbnailStyles.map((t) => `- ${t.nombre}: ${t.descripcion}`));
  const existing = await listItems(projectId);
  if (existing.length) lines.push('\n## Ideas que ya tengo (no las repitas)', ...existing.slice(0, 40).map((i) => `- ${i.title}`));
  if (opts.extra) lines.push(`\n## Petición\n${opts.extra}`);

  const r = await askClaude(
    `${lines.join('\n')}\n\nPropón ${count} ideas de vídeo nuevas para este proyecto, inspiradas en lo que funciona (outliers) y sin repetir las que ya tengo.
Devuelve SOLO un JSON: {"ideas": [{"titulo": "título listo para publicar", "angulo": "1-2 frases de por qué puede funcionar", "miniatura": "concepto concreto de miniatura", "formula": "${p.thumbnailStyles.length ? 'nombre de uno de mis estilos' : 'estilo de miniatura en 3-4 palabras'}", "formato": "long" o "short"}]}`,
    { system: 'Eres un estratega de YouTube faceless. Respondes en el idioma del proyecto, de forma concreta. Respondes solo con JSON válido.', timeoutMs: 240_000 },
  );
  const ideas = parseJsonReply<{ ideas: { titulo: string; angulo: string; miniatura: string; formula?: string; formato?: string }[] }>(r.text).ideas ?? [];
  return addItems(
    projectId,
    ideas.map((i) => ({ title: i.titulo, angle: i.angulo, thumbnail: i.miniatura, formula: i.formula, format: i.formato === 'short' ? 'short' : 'long', source: 'ai' as const })),
  );
}

export async function boardsOfProject(projectId: string) {
  return (await listBoards()).filter((b) => b.projectId === projectId).map(({ nodes, edges, analysis, ...b }) => ({ ...b, channels: nodes.filter((n) => n.type === 'channel').length, ideas: nodes.filter((n) => n.type === 'idea').length }));
}


// ---------- Vídeos publicados en el canal del proyecto
// Compara los vídeos recientes del canal (ya guardados en Postgres; la sincronización solo gasta cuota si están caducados)
// con las tarjetas que aún no están en «Subido». No adivina: solo propone, y el usuario confirma o descarta.
export interface PublishedVideo {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail: string;
  isShort: boolean;
  views: number;
}
export interface PublishedMatch {
  itemId: string;
  video: PublishedVideo;
}

const DAY = 86400_000;
const STOP = new Set(['los', 'las', 'del', 'que', 'una', 'uno', 'con', 'por', 'para', 'the', 'and', 'you', 'mas', 'como', 'esta', 'este', 'sus']);
function tokens(t: string) {
  return new Set(
    t
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3 && !STOP.has(w)),
  );
}
/** Coeficiente de Dice entre las palabras de dos títulos (0-1). */
function similarity(a: string, b: string) {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return (2 * n) / (A.size + B.size);
}
const dismissKey = (projectId: string) => `published-dismissed:${projectId}`;
const toPublished = (v: { id: string; title: string; publishedAt: string; thumbnail: string; isShort: boolean; views: number }): PublishedVideo => ({
  id: v.id,
  title: v.title,
  publishedAt: v.publishedAt,
  thumbnail: v.thumbnail,
  isShort: v.isShort,
  views: v.views,
});

export async function publishedStatus(projectId: string): Promise<{ matches: PublishedMatch[]; orphans: PublishedVideo[] }> {
  const p = await getProject(projectId);
  if (!p.channelId) return { matches: [], orphans: [] };
  await syncChannel(p.channelId).catch(() => undefined);
  const items = await listItems(projectId);
  const linked = new Set(items.map((i) => i.publishedVideoId).filter(Boolean));
  const dismissed = new Set(await getSetting<string[]>(dismissKey(projectId), []));
  // Solo lo publicado mientras usas el proyecto (como mucho, los últimos 60 días)
  const since = Math.max(+new Date(p.createdAt) - 2 * DAY, Date.now() - 60 * DAY);
  const recent = (await channelVideos(p.channelId, 60)).filter((v) => +new Date(v.publishedAt) >= since && !linked.has(v.id));
  const open = items.filter((i) => i.status !== 'subido' && i.status !== 'descartado' && !i.publishedVideoId);

  const matches: PublishedMatch[] = [];
  const used = new Set<string>();
  const orphans: PublishedVideo[] = [];
  for (const v of recent) {
    let best: { id: string; s: number } | undefined;
    const at = +new Date(v.publishedAt);
    for (const i of open) {
      if (used.has(i.id) || dismissed.has(`${i.id}:${v.id}`)) continue;
      // Un vídeo publicado antes de crear la tarjeta no puede ser esa tarjeta
      if (at < +new Date(i.createdAt) - 3600_000) continue;
      // Si se publicó cerca de la fecha prevista, basta con un título parecido (a veces se retoca al publicar)
      const near = i.scheduledAt && Math.abs(at - +new Date(i.scheduledAt + 'T12:00:00')) <= 3 * DAY;
      const sc = similarity(i.title, v.title);
      if (sc >= (near ? 0.4 : 0.6) && (!best || sc > best.s)) best = { id: i.id, s: sc };
    }
    if (best) {
      used.add(best.id);
      matches.push({ itemId: best.id, video: toPublished(v) });
    } else if (!dismissed.has(`-:${v.id}`)) orphans.push(toPublished(v));
  }
  return { matches, orphans: orphans.slice(0, 5) };
}

/** Marca una tarjeta como publicada con ese vídeo (pasa a «Subido»). */
export async function linkPublished(itemId: string, videoId: string) {
  const v = await getVideoRow(videoId);
  if (!v) throw new YTError('No encuentro ese vídeo en la base de datos.', 404);
  return updateItem(itemId, { status: 'subido', publishedVideoId: v.id, scheduledAt: v.publishedAt.slice(0, 10) });
}

/** Crea una tarjeta en «Subido» para un vídeo publicado que no tenía tarjeta. */
export async function addPublished(projectId: string, videoId: string) {
  const v = await getVideoRow(videoId);
  if (!v) throw new YTError('No encuentro ese vídeo en la base de datos.', 404);
  const [it] = await addItems(projectId, [{ title: v.title, format: v.isShort ? 'short' : 'long', status: 'subido', publishedVideoId: v.id, scheduledAt: v.publishedAt.slice(0, 10) }]);
  return it;
}

/** «No es este» / «Ignorar»: no lo vuelve a proponer. */
export async function dismissPublished(projectId: string, videoId: string, itemId?: string) {
  const list = await getSetting<string[]>(dismissKey(projectId), []);
  const key = `${itemId ?? '-'}:${videoId}`;
  if (!list.includes(key)) await setSetting(dismissKey(projectId), [...list, key].slice(-500));
}
