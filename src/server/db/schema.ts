// Esquema Postgres (Drizzle). Funciona igual con PGlite (embebido) y con un Postgres real (Docker).
import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp } from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const big = (name: string) => bigint(name, { mode: 'number' });

export const channels = pgTable('channels', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  handle: text('handle'),
  description: text('description').notNull().default(''),
  thumbnail: text('thumbnail').notNull().default(''),
  banner: text('banner'),
  country: text('country'),
  publishedAt: ts('published_at').notNull(),
  subscribers: big('subscribers').notNull().default(0),
  hiddenSubscribers: boolean('hidden_subscribers').notNull().default(false),
  views: big('views').notNull().default(0),
  videoCount: integer('video_count').notNull().default(0),
  uploadsPlaylist: text('uploads_playlist').notNull(),
  topics: jsonb('topics').$type<string[]>().notNull().default([]),
  keywords: text('keywords'),
  // Sincronización
  statsUpdatedAt: ts('stats_updated_at').notNull().defaultNow(),
  videosSyncedAt: ts('videos_synced_at'), // última comprobación de vídeos nuevos
  backfillToken: text('backfill_token'), // siguiente página del historial pendiente
  backfillDone: boolean('backfill_done').notNull().default(false),
  lastViewedAt: ts('last_viewed_at'),
  // Favorito: se vigila solo (RSS cada 30 min) y aparece en «Analizar canal»
  favoritedAt: ts('favorited_at'),
  // Tipo de canal (clasificado una vez): faceless | presentador | medio | otro
  kind: text('kind'),
  kindReason: text('kind_reason'),
  kindAt: ts('kind_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const videos = pgTable(
  'videos',
  {
    id: text('id').primaryKey(),
    channelId: text('channel_id').notNull(),
    channelTitle: text('channel_title').notNull().default(''),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    publishedAt: ts('published_at').notNull(),
    thumbnail: text('thumbnail').notNull().default(''),
    duration: integer('duration').notNull().default(0),
    views: big('views').notNull().default(0),
    likes: big('likes').notNull().default(0),
    comments: big('comments').notNull().default(0),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    categoryId: text('category_id'),
    language: text('language'),
    isShort: boolean('is_short').notNull().default(false),
    statsUpdatedAt: ts('stats_updated_at').notNull().defaultNow(),
    firstSeenAt: ts('first_seen_at').notNull().defaultNow(),
  },
  (t) => [index('videos_channel_published_idx').on(t.channelId, t.publishedAt)],
);

export const channelSnapshots = pgTable(
  'channel_snapshots',
  {
    channelId: text('channel_id').notNull(),
    at: ts('at').notNull(),
    subscribers: big('subscribers').notNull(),
    views: big('views').notNull(),
    videoCount: integer('video_count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.channelId, t.at] })],
);

/** Histórico de vistas de vídeos recientes (para ver la velocidad de un vídeo nuevo). */
export const videoSnapshots = pgTable(
  'video_snapshots',
  {
    videoId: text('video_id').notNull(),
    at: ts('at').notNull(),
    views: big('views').notNull(),
  },
  (t) => [primaryKey({ columns: [t.videoId, t.at] })],
);

export const nicheSearches = pgTable(
  'niche_searches',
  {
    id: text('id').primaryKey(),
    q: text('q').notNull(),
    paramsKey: text('params_key').notNull(),
    params: jsonb('params').notNull(),
    result: jsonb('result').notNull(),
    score: real('score').notNull(),
    medianViews: real('median_views').notNull(),
    verdict: text('verdict').notNull(),
    saved: boolean('saved').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('niche_searches_key_idx').on(t.paramsKey, t.createdAt)],
);

export const boards = pgTable('boards', {
  id: text('id').primaryKey(),
  projectId: text('project_id'),
  name: text('name').notNull(),
  description: text('description'),
  targetChannelId: text('target_channel_id'),
  nodes: jsonb('nodes').notNull().default([]),
  edges: jsonb('edges').notNull().default([]),
  viewport: jsonb('viewport'),
  analysis: jsonb('analysis'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
});

export const quota = pgTable('quota', {
  day: text('day').primaryKey(), // fecha en hora del Pacífico (cuando se reinicia la cuota)
  units: integer('units').notNull().default(0),
});

/** Caché de respuestas crudas de la API (búsquedas, handles…). */
export const apiCache = pgTable('api_cache', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  at: ts('at').notNull().defaultNow(),
});

/** Proyecto = uno de tus canales (o uno que vas a crear). */
export const projects = pgTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  niche: text('niche'), // de qué va el canal (se usa para la IA y para crear paneles)
  color: text('color').notNull().default('#3987e5'),
  channelId: text('channel_id'), // canal de YouTube vinculado (sincronizado por la API)
  format: text('format').notNull().default('long'), // long | shorts | both
  thumbnailStyles: jsonb('thumbnail_styles').notNull().default([]),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Pieza de contenido del Kanban (idea → guion → edición → preparado → subido). */
export const contentItems = pgTable(
  'content_items',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').notNull(),
    title: text('title').notNull(),
    angle: text('angle'),
    thumbnail: text('thumbnail'), // concepto de miniatura
    formula: text('formula'), // estilo de miniatura
    format: text('format').notNull().default('long'),
    status: text('status').notNull().default('idea'),
    position: real('position').notNull().default(0),
    scheduledAt: text('scheduled_at'), // fecha de publicación prevista (YYYY-MM-DD)
    publishedVideoId: text('published_video_id'),
    notes: text('notes'),
    inspiration: jsonb('inspiration').notNull().default([]),
    source: text('source').notNull().default('manual'), // manual | ai | board
    boardId: text('board_id'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('content_items_project_idx').on(t.projectId, t.status, t.position)],
);

/** Vídeos en seguimiento: se refrescan cada pocas horas para tener gráfica por días y detectar cambios. */
export const trackedVideos = pgTable('tracked_videos', {
  videoId: text('video_id').primaryKey(),
  since: ts('since').notNull().defaultNow(),
  lastChecked: ts('last_checked'),
  thumbHash: text('thumb_hash'), // huella de la miniatura actual
  thumbFile: text('thumb_file'), // copia local de la miniatura actual (data/thumbs)
});

/** Cambios detectados en un vídeo (título, descripción, tags, miniatura). */
export const videoChanges = pgTable(
  'video_changes',
  {
    id: text('id').primaryKey(),
    videoId: text('video_id').notNull(),
    at: ts('at').notNull().defaultNow(),
    field: text('field').notNull(), // title | description | tags | thumbnail
    oldValue: text('old_value'),
    newValue: text('new_value'),
  },
  (t) => [index('video_changes_video_idx').on(t.videoId, t.at)],
);

/** «Outliers del día» del Niche Finder: uno por día e idioma. */
export const dailyFeeds = pgTable('daily_feeds', {
  id: text('id').primaryKey(), // `${día}:${idioma}`
  day: text('day').notNull(),
  lang: text('lang').notNull(),
  result: jsonb('result').notNull(),
  quotaUsed: integer('quota_used').notNull().default(0),
  createdAt: ts('created_at').notNull().defaultNow(),
});
