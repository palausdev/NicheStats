// Tipos compartidos entre servidor y cliente

export interface Channel {
  id: string;
  title: string;
  handle?: string;
  description: string;
  thumbnail: string;
  banner?: string;
  country?: string;
  publishedAt: string;
  subscribers: number;
  hiddenSubscribers: boolean;
  views: number;
  videoCount: number;
  uploadsPlaylist: string;
  topics: string[];
  keywords?: string;
}

export interface Video {
  id: string;
  channelId: string;
  channelTitle: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnail: string;
  duration: number; // segundos
  views: number;
  likes: number;
  comments: number;
  tags: string[];
  categoryId?: string;
  language?: string;
  isShort: boolean;
  firstSeenAt?: string; // cuándo lo guardamos por primera vez
  statsUpdatedAt?: string;
}

export interface ScoredVideo extends Video {
  baseline: number; // mediana de vídeos vecinos del mismo formato
  score: number; // views / baseline
  ageDays: number;
  viewsPerDay: number;
  engagement: number; // (likes + comentarios) / views
}

export interface KeywordStat {
  term: string;
  count: number;
  medianScore: number;
  totalViews: number;
  medianViews: number;
}

export interface BucketStat {
  label: string;
  count: number;
  medianViews: number;
  medianScore: number;
}

export interface FormatStats {
  count: number;
  medianViews: number;
  avgViews: number;
  outliers: number;
  outlierRate: number;
  uploadsPerWeek: number; // últimos 90 días
  medianEngagement: number;
  avgDuration: number;
}

export interface TitleStats {
  avgLength: number;
  withNumber: number;
  withQuestion: number;
  withCaps: number;
  withEmoji: number;
  withBrackets: number;
}

export interface SyncInfo {
  loaded: number; // vídeos guardados en la base de datos
  total: number; // vídeos públicos según YouTube
  backfilling: boolean; // descargando el historial en segundo plano
  backfillDone: boolean;
  checkedAt?: string; // última comprobación de vídeos nuevos
  newVideos: number; // vídeos nuevos detectados en esta visita
  fromDb: boolean; // servido desde la base de datos sin gastar cuota
  quotaUsed: number;
}

export interface ChannelAnalysis {
  channel: Channel;
  favorite?: boolean;
  sync: SyncInfo;
  fetchedAt: string;
  sampleSize: number;
  videos: ScoredVideo[];
  long: FormatStats;
  shorts: FormatStats;
  kpis: {
    ageDays: number;
    viewsPerSub: number;
    avgViewsPerVideo: number; // total views / videoCount
    recentMedianViews: number; // mediana últimos 30 largos
    viewsLast30: number;
    viewsLast90: number;
    estMonthlyViews: number;
    lastUploadDaysAgo: number | null;
    medianGapDays: number | null;
    growth?: { days: number; subs: number; views: number } | null;
  };
  outliers: ScoredVideo[];
  keywords: KeywordStat[];
  tags: { tag: string; count: number }[];
  byWeekday: BucketStat[];
  byHour: BucketStat[];
  byDuration: BucketStat[];
  titles: { all: TitleStats; outliers: TitleStats };
}

export interface ChannelSnapshot {
  channelId: string;
  at: string;
  subscribers: number;
  views: number;
  videoCount: number;
}

// ---------- Niche finder
export interface NicheVideo extends Video {
  channelSubs: number;
  channelCreated: string;
  channelVideoCount: number;
  ratio: number; // views / subs del canal
  ageDays: number;
  viewsPerDay: number;
}

export interface NicheChannel {
  id: string;
  title: string;
  thumbnail: string;
  subscribers: number;
  views: number;
  videoCount: number;
  publishedAt: string;
  ageDays: number;
  appearances: number;
  resultViews: number;
  bestRatio: number;
  avgViewsPerVideo: number;
}

export interface NicheMetrics {
  score: number; // 0-100
  demand: number; // 0-100
  competition: number; // 0-100 (alto = mucha competencia)
  opportunity: number; // 0-100
  freshness: number; // 0-100
  medianViews: number;
  medianSubs: number;
  bigChannelShare: number; // % resultados de canales >1M
  smallChannelHits: number; // vídeos de canales <100k con views > subs
  newChannelHits: number; // canales < 1 año con vídeo viral
  distinctChannels: number;
  avgDuration: number;
  shortsShare: number;
  verdict: string;
  insights: string[];
}

export type NicheFormat = 'all' | 'long' | 'medium' | 'longOnly' | 'shorts';

export interface NicheSearchParams {
  q: string;
  publishedWithin: number; // días, 0 = siempre
  format: NicheFormat; // long = >4 min (medium + long)
  order: 'viewCount' | 'relevance' | 'date';
  region?: string;
  language?: string;
  pages: number; // 1 o 2
}

export interface NicheResult {
  id: string;
  saved: boolean;
  fromCache: boolean;
  params: NicheSearchParams;
  fetchedAt: string;
  videos: NicheVideo[];
  channels: NicheChannel[];
  metrics: NicheMetrics;
  keywords: KeywordStat[];
  suggestions: string[];
  quotaUsed: number;
}

export interface SavedNiche {
  id: string;
  q: string;
  params: NicheSearchParams;
  score: number;
  medianViews: number;
  verdict: string;
  saved: boolean;
  createdAt: string;
}

// ---------- Paneles (tipo Miro)
export interface BoardNode {
  id: string;
  type: 'channel' | 'video' | 'note' | 'text' | 'frame' | 'idea' | 'formula' | 'insight';
  position: { x: number; y: number };
  data: Record<string, any>;
  width?: number;
  height?: number;
  style?: Record<string, any>;
  zIndex?: number;
  parentId?: string;
}

export interface BoardEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  label?: string;
  type?: string;
  style?: Record<string, any>;
}

export interface Board {
  id: string;
  projectId?: string;
  name: string;
  description?: string;
  targetChannelId?: string;
  nodes: BoardNode[];
  edges: BoardEdge[];
  viewport?: { x: number; y: number; zoom: number };
  analysis?: CompetitionAnalysis;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelCardData {
  channelId: string;
  title: string;
  thumbnail: string;
  handle?: string;
  subscribers: number;
  views: number;
  videoCount: number;
  medianViews: number;
  outliers: number;
  uploadsPerWeek: number;
  lastUploadDaysAgo: number | null;
  shortsShare: number;
  updatedAt: string;
  role: 'target' | 'competitor' | 'reference';
  fit?: number; // 0-10: encaje con la idea (valorado por Claude)
  faceless?: boolean | null;
  reason?: string;
  topOutliers: { id: string; title: string; thumbnail: string; views: number; score: number }[];
}

export interface CompetitorRow {
  channelId: string;
  title: string;
  thumbnail: string;
  role: 'target' | 'competitor';
  subscribers: number;
  medianViews: number;
  viewsPerSub: number;
  uploadsPerWeek: number;
  outlierRate: number;
  engagement: number;
  avgDurationMin: number;
  shortsShare: number;
  viewsLast30: number;
  lastUploadDaysAgo: number | null;
}

export interface Opportunity {
  term: string;
  competitorVideos: number;
  medianScore: number;
  medianViews: number;
  coveredByTarget: number;
  examples: { id: string; title: string; channelTitle: string; views: number; score: number; thumbnail: string }[];
}

export interface CompetitionAnalysis {
  generatedAt: string;
  target?: CompetitorRow;
  rows: CompetitorRow[];
  topOutliers: (ScoredVideo & { channelThumb: string })[];
  opportunities: Opportunity[];
  bestDuration: BucketStat[];
  bestWeekdays: BucketStat[];
  titlePatterns: { outliers: TitleStats; rest: TitleStats };
  recommendations: { title: string; detail: string; kind: 'topic' | 'format' | 'cadence' | 'title' | 'general' }[];
  ai?: { text: string; generatedAt: string; model: string; strategy?: AiStrategy };
}

// ---------- Proyectos (tus canales) y Kanban de contenido
export type ContentStatus = 'idea' | 'guion' | 'edicion' | 'preparado' | 'subido' | 'descartado';

export const CONTENT_COLUMNS: { key: ContentStatus; label: string; color: string }[] = [
  { key: 'idea', label: 'Ideas', color: '#8a8a8a' },
  { key: 'guion', label: 'Guion', color: '#3987e5' },
  { key: 'edicion', label: 'Edición', color: '#9085e9' },
  { key: 'preparado', label: 'Preparado', color: '#c98500' },
  { key: 'subido', label: 'Subido', color: '#199e70' },
];

export interface ThumbnailStyle {
  nombre: string;
  descripcion: string;
  elementos?: string[];
  texto?: string;
  colores?: string;
  examples?: { id: string; thumbnail: string; title: string; views: number }[];
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  niche?: string;
  color: string;
  channelId?: string;
  format: 'long' | 'shorts' | 'both';
  thumbnailStyles: ThumbnailStyle[];
  createdAt: string;
  updatedAt: string;
}

export interface ContentItem {
  id: string;
  projectId: string;
  title: string;
  angle?: string;
  thumbnail?: string;
  formula?: string;
  format: 'long' | 'short';
  status: ContentStatus;
  position: number;
  scheduledAt?: string; // YYYY-MM-DD
  publishedVideoId?: string;
  notes?: string;
  inspiration: { id: string; thumbnail: string; title: string; views: number }[];
  source: 'manual' | 'ai' | 'board';
  boardId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary extends Project {
  channel?: { id: string; title: string; thumbnail: string; handle?: string; subscribers: number; views: number; videoCount: number };
  counts: Record<ContentStatus, number>;
  nextScheduled?: { title: string; scheduledAt: string; status: ContentStatus };
  boards: number;
  /** Tarjetas con la fecha prevista ya pasada que aún no están en «Subido». */
  overdue: number;
  /** Fecha del último vídeo del canal vinculado (de la base de datos). */
  lastVideoAt?: string;
}

/** Inicio: resumen de los canales vinculados a proyectos en un periodo (7, 28 o 90 días). */
export interface HomeChannel {
  id: string;
  title: string;
  handle?: string;
  thumbnail: string;
  color: string; // color del proyecto
  subscribers: number;
  views: number;
  videoCount: number;
  /** Suscriptores ganados desde `growthSince` (el primer snapshot del periodo); sin dato si aún no hay historial. */
  subsGained?: number;
  growthSince?: string;
  periodViews: number; // vistas acumuladas por los vídeos publicados en el periodo
  periodVideos: number;
  medianViews: number;
  outliers: number;
  lastUploadAt?: string;
  best?: { id: string; title: string; views: number; score: number; publishedAt: string };
  spark: { id: string; views: number; outlier: boolean }[];
  statsUpdatedAt?: string;
}

export interface HomeSummary {
  days: number;
  from: string;
  to: string;
  channels: HomeChannel[];
  totals: { periodViews: number; periodVideos: number; subscribers: number; outliers: number };
  /** Vistas de los vídeos nuevos agrupadas por día (7 días) o semana de publicación: { label, [channelId]: vistas } */
  buckets: ({ label: string } & Record<string, number | string>)[];
  quotaUsed: number;
}

/** Estrategia de la IA en formato estructurado (para pintarla bonita en el panel). */
export interface AiStrategy {
  titulo: string;
  diagnostico: string;
  avisos?: string[]; // datos débiles o con poca muestra
  angulos: { nombre: string; evidencia: string[]; porque: string; recomendacion: string }[];
  ideas: { titulo: string; angulo: string; miniatura: string; grupo: number; basadoEn?: string[] }[];
  formato: { duracion?: string; shorts?: string; frecuencia?: string; dia?: string; notas?: string };
  evitar: string[];
}

/** Resumen de un canal favorito, calculado con lo guardado (0 unidades). */
export interface FavoriteChannel {
  id: string;
  title: string;
  handle?: string;
  thumbnail: string;
  subscribers: number;
  hiddenSubscribers: boolean;
  videoCount: number;
  favoritedAt: string;
  growth: { days: number; subs: number; views: number } | null;
  lastUploadDaysAgo: number | null;
  last7: number; // vídeos publicados en los últimos 7 días
  bestRecent: number | null; // mejor multiplicador de los últimos 14 días
  medianViews: number; // de largos (o Shorts si no tiene largos)
  outlierRate: number; // 0–1
  medianGapDays: number | null;
  estMonthlyViews: number;
  checkedAt?: string;
}

export interface FavoriteVideo {
  id: string;
  title: string;
  thumbnail: string;
  views: number;
  score: number;
  publishedAt: string;
  isShort: boolean;
  channelId: string;
  channelTitle: string;
}

export interface FavoritesOverview {
  channels: FavoriteChannel[];
  outliers: FavoriteVideo[]; // outliers de los últimos 14 días
}
