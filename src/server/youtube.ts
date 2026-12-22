// Cliente de YouTube Data API v3. Las búsquedas se cachean en Postgres; canales y vídeos se guardan en sus tablas.
import type { Channel, Video } from '@/lib/types';
import { truncate, wellFormed } from '@/lib/text';
import { addQuota, cacheGet, cacheSet, getYoutubeKey } from './store';
import { knownShorts } from './repo';

const BASE = 'https://www.googleapis.com/youtube/v3';
const COST: Record<string, number> = { search: 100, channels: 1, videos: 1, playlistItems: 1, commentThreads: 1 };

const H = 3600_000;

export class YTError extends Error {
  constructor(message: string, public status = 500, public reason?: string) {
    super(message);
  }
}

async function yt<T = any>(endpoint: string, params: Record<string, string | number | undefined>, ttl = 6 * H): Promise<T> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') clean[k] = String(v);
  const qs = new URLSearchParams(clean).toString();
  const cacheKey = `yt:${endpoint}?${qs}`;
  if (ttl > 0) {
    const hit = await cacheGet<T>(cacheKey, ttl);
    if (hit) return hit;
  }

  const key = await getYoutubeKey();
  if (!key) throw new YTError('Falta la clave de YouTube Data API. Añádela en .env (YOUTUBE_API_KEY) o en Ajustes.', 400, 'noKey');

  const res = await fetch(`${BASE}/${endpoint}?${qs}&key=${encodeURIComponent(key)}`);
  await addQuota(COST[endpoint] ?? 1);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.status;
    let msg = body?.error?.message ?? `YouTube API ${res.status}`;
    if (reason === 'quotaExceeded') msg = 'Cuota diaria de YouTube API agotada. Se reinicia a medianoche (hora del Pacífico).';
    if (reason === 'keyInvalid' || res.status === 400 && /API key/i.test(msg)) msg = 'La clave de YouTube API no es válida.';
    throw new YTError(msg.replace(/<[^>]+>/g, ''), res.status, reason);
  }
  if (ttl > 0) await cacheSet(cacheKey, body);
  return body as T;
}

// ---------- Utilidades
export function parseDuration(iso?: string): number {
  if (!iso) return 0;
  const m = iso.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (+(m[1] ?? 0)) * 86400 + (+(m[2] ?? 0)) * 3600 + (+(m[3] ?? 0)) * 60 + (+(m[4] ?? 0));
}

const bestThumb = (t: any) => t?.maxres?.url ?? t?.high?.url ?? t?.medium?.url ?? t?.default?.url ?? '';
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

function toChannel(it: any): Channel {
  const s = it.snippet ?? {};
  const st = it.statistics ?? {};
  return {
    id: it.id,
    title: wellFormed(s.title ?? ''),
    handle: s.customUrl,
    description: wellFormed(s.description ?? ''),
    thumbnail: s.thumbnails?.high?.url ?? s.thumbnails?.medium?.url ?? s.thumbnails?.default?.url ?? '',
    banner: it.brandingSettings?.image?.bannerExternalUrl,
    country: s.country,
    publishedAt: s.publishedAt,
    subscribers: +(st.subscriberCount ?? 0),
    hiddenSubscribers: !!st.hiddenSubscriberCount,
    views: +(st.viewCount ?? 0),
    videoCount: +(st.videoCount ?? 0),
    uploadsPlaylist: it.contentDetails?.relatedPlaylists?.uploads ?? 'UU' + String(it.id).slice(2),
    topics: (it.topicDetails?.topicCategories ?? []).map((u: string) => decodeURIComponent(u.split('/').pop() ?? '').replace(/_/g, ' ')),
    keywords: it.brandingSettings?.channel?.keywords,
  };
}

function toVideo(it: any): Video {
  const s = it.snippet ?? {};
  const st = it.statistics ?? {};
  return {
    id: it.id,
    channelId: s.channelId,
    channelTitle: s.channelTitle,
    title: wellFormed(s.title ?? ''),
    description: wellFormed(truncate(s.description ?? '', 500)),
    publishedAt: s.publishedAt,
    thumbnail: s.thumbnails?.medium?.url ?? bestThumb(s.thumbnails),
    duration: parseDuration(it.contentDetails?.duration),
    views: +(st.viewCount ?? 0),
    likes: +(st.likeCount ?? 0),
    comments: +(st.commentCount ?? 0),
    tags: (s.tags ?? []).map(wellFormed),
    categoryId: s.categoryId,
    language: s.defaultAudioLanguage ?? s.defaultLanguage,
    isShort: false,
  };
}

// ---------- Detección de Shorts
// La API no marca los Shorts. <=60s se consideran Short; entre 61s y 3min se comprueba
// la URL /shorts/{id} (200 = Short, 303 = vídeo normal). Resultado cacheado para siempre.
async function probeShort(id: string): Promise<boolean | undefined> {
  const k = `short:${id}`;
  const hit = await cacheGet<{ v: boolean }>(k, Infinity);
  if (hit) return hit.v;
  try {
    const r = await fetch(`https://www.youtube.com/shorts/${id}`, { method: 'HEAD', redirect: 'manual', headers: { Cookie: 'SOCS=CAI' }, signal: AbortSignal.timeout(4000) });
    let v: boolean | undefined;
    if (r.status === 200) v = true;
    else if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get('location') ?? '';
      if (loc.includes('/watch')) v = false;
    }
    if (v !== undefined) await cacheSet(k, { v });
    return v;
  } catch {
    return undefined;
  }
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

async function markShorts(videos: Video[]) {
  // Lo que ya sabemos de la base de datos no se vuelve a comprobar
  const known = await knownShorts(videos.map((v) => v.id));
  for (const v of videos) v.isShort = known.get(v.id) ?? (v.duration > 0 && v.duration <= 60);
  const candidates = videos.filter((v) => !known.has(v.id) && v.duration > 60 && v.duration <= 180);
  await pool(candidates, 24, async (v) => {
    const r = await probeShort(v.id);
    v.isShort = r ?? /#shorts?\b/i.test(v.title + ' ' + v.description);
  });
}

// ---------- API pública
export async function getChannels(ids: string[]): Promise<Channel[]> {
  const uniq = [...new Set(ids.filter(Boolean))];
  const out: Channel[] = [];
  for (const c of chunk(uniq, 50)) {
    const r = await yt('channels', { part: 'snippet,statistics,contentDetails,brandingSettings,topicDetails', id: c.join(','), maxResults: 50 }, 0);
    out.push(...(r.items ?? []).map(toChannel));
  }
  return out;
}

export async function getChannel(id: string): Promise<Channel> {
  const [c] = await getChannels([id]);
  if (!c) throw new YTError('Canal no encontrado', 404);
  return c;
}

export async function getVideos(ids: string[]): Promise<Video[]> {
  const uniq = [...new Set(ids.filter(Boolean))];
  const out: Video[] = [];
  for (const c of chunk(uniq, 50)) {
    const r = await yt('videos', { part: 'snippet,statistics,contentDetails', id: c.join(','), maxResults: 50 }, 0);
    out.push(...(r.items ?? []).map(toVideo));
  }
  await markShorts(out);
  return out;
}

/** Una tanda de IDs de la lista de subidas (1 unidad por página de 50). */
export async function getUploadIds(playlistId: string, maxPages: number, pageToken?: string): Promise<{ ids: string[]; next?: string }> {
  const ids: string[] = [];
  let token = pageToken;
  for (let p = 0; p < maxPages; p++) {
    const r: any = await yt('playlistItems', { part: 'contentDetails', playlistId, maxResults: 50, pageToken: token }, 0);
    for (const it of r.items ?? []) ids.push(it.contentDetails.videoId);
    token = r.nextPageToken;
    if (!token) break;
  }
  return { ids, next: token };
}

/** Últimos ~15 vídeos del canal por su feed RSS público: gratis, sin cuota. */
export async function rssLatest(channelId: string): Promise<{ id: string; publishedAt: string; title: string }[] | null> {
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const xml = await r.text();
    const out: { id: string; publishedAt: string; title: string }[] = [];
    const unescape = (t: string) => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    for (const entry of xml.split('<entry>').slice(1)) {
      const id = entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
      const publishedAt = entry.match(/<published>([^<]+)<\/published>/)?.[1];
      const title = entry.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
      if (id && publishedAt) out.push({ id, publishedAt, title: unescape(title) });
    }
    return out;
  } catch {
    return null;
  }
}

/** Resuelve URL de canal / @handle / ID / URL de vídeo / nombre a un channelId. */
export async function resolveChannelId(input: string): Promise<string> {
  const s = input.trim();
  if (!s) throw new YTError('Introduce un canal', 400);
  let m = s.match(/(UC[\w-]{22})/);
  if (m) return m[1];

  m = s.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) {
    const r = await yt('videos', { part: 'snippet', id: m[1] });
    const cid = r.items?.[0]?.snippet?.channelId;
    if (cid) return cid;
  }

  m = s.match(/(?:youtube\.com\/)?(@[\w.\-·]+)/u) ?? s.match(/^(@?[\w.\-]{3,30})$/u);
  if (m) {
    const handle = m[1].startsWith('@') ? m[1] : '@' + m[1];
    const r = await yt('channels', { part: 'id', forHandle: handle }, 24 * 7 * H);
    if (r.items?.[0]?.id) return r.items[0].id;
  }

  m = s.match(/youtube\.com\/user\/([\w.\-]+)/);
  if (m) {
    const r = await yt('channels', { part: 'id', forUsername: m[1] }, 24 * 7 * H);
    if (r.items?.[0]?.id) return r.items[0].id;
  }

  // Último recurso: búsqueda (100 unidades)
  const q = s.replace(/^https?:\/\/(www\.)?youtube\.com\/(c\/)?/, '');
  const r = await yt('search', { part: 'snippet', type: 'channel', q, maxResults: 1 }, 24 * 7 * H);
  const id = r.items?.[0]?.snippet?.channelId ?? r.items?.[0]?.id?.channelId;
  if (!id) throw new YTError(`No encuentro el canal "${s}"`, 404);
  return id;
}

export interface SearchVideoOpts {
  q: string;
  order?: string;
  publishedAfter?: string;
  videoDuration?: string;
  regionCode?: string;
  relevanceLanguage?: string;
  pages?: number;
  channelId?: string;
}

/** search.list de vídeos (100 unidades por página de 50). Devuelve ids. */
export async function searchVideoIds(o: SearchVideoOpts): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  for (let p = 0; p < (o.pages ?? 1); p++) {
    const r: any = await yt(
      'search',
      {
        part: 'id',
        type: 'video',
        q: o.q,
        order: o.order ?? 'viewCount',
        publishedAfter: o.publishedAfter,
        videoDuration: o.videoDuration && o.videoDuration !== 'any' ? o.videoDuration : undefined,
        regionCode: o.regionCode,
        relevanceLanguage: o.relevanceLanguage,
        channelId: o.channelId,
        maxResults: 50,
        pageToken,
      },
      24 * H,
    );
    for (const it of r.items ?? []) if (it.id?.videoId) ids.push(it.id.videoId);
    pageToken = r.nextPageToken;
    if (!pageToken) break;
  }
  return ids;
}

export async function searchChannelIds(q: string, opts: { regionCode?: string; relevanceLanguage?: string } = {}): Promise<string[]> {
  const r: any = await yt('search', { part: 'id', type: 'channel', q, maxResults: 50, ...opts }, 24 * H);
  return (r.items ?? []).map((it: any) => it.id?.channelId).filter(Boolean);
}

/** Sugerencias de autocompletado de YouTube (gratis, sin cuota). */
export async function suggest(q: string, hl = 'es'): Promise<string[]> {
  const k = `suggest:${hl}:${q}`;
  const hit = await cacheGet<string[]>(k, 24 * H);
  if (hit) return hit;
  try {
    const r = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=${hl}&q=${encodeURIComponent(q)}`);
    const j = JSON.parse(await r.text());
    const out = (j?.[1] ?? []).filter((x: string) => x.toLowerCase() !== q.toLowerCase()).slice(0, 12);
    await cacheSet(k, out);
    return out;
  } catch {
    return [];
  }
}

// ---------- Ficha de un vídeo
export interface VideoExtra {
  definition?: string;
  caption?: boolean;
  licensed?: boolean;
  madeForKids?: boolean;
  privacy?: string;
  live?: string;
  categoryId?: string;
  topics: string[];
  maxres: boolean;
}

/** Un vídeo con todos sus datos (1 unidad). */
export async function getVideoFull(id: string): Promise<{ video: Video; extra: VideoExtra }> {
  const r: any = await yt('videos', { part: 'snippet,statistics,contentDetails,status,topicDetails', id }, 0);
  const it = r.items?.[0];
  if (!it) throw new YTError('Vídeo no encontrado o privado', 404);
  const video = toVideo(it);
  await markShorts([video]);
  const s = it.snippet ?? {};
  // La descripción completa (toVideo la recorta para guardarla)
  video.description = wellFormed(s.description ?? '');
  return {
    video,
    extra: {
      definition: it.contentDetails?.definition,
      caption: it.contentDetails?.caption === 'true',
      licensed: it.contentDetails?.licensedContent,
      madeForKids: it.status?.madeForKids,
      privacy: it.status?.privacyStatus,
      live: s.liveBroadcastContent,
      categoryId: s.categoryId,
      topics: (it.topicDetails?.topicCategories ?? []).map((u: string) => decodeURIComponent(u.split('/').pop() ?? '').replace(/_/g, ' ')),
      maxres: !!s.thumbnails?.maxres,
    },
  };
}

export interface Comment {
  id: string;
  author: string;
  authorAvatar: string;
  text: string;
  likes: number;
  replies: number;
  publishedAt: string;
  updated: boolean;
}

/** Comentarios principales (1 unidad por 100). Cacheados 6 h. */
export async function getComments(videoId: string, order: 'relevance' | 'time' = 'relevance', max = 50): Promise<{ disabled: boolean; comments: Comment[] }> {
  try {
    const r: any = await yt('commentThreads', { part: 'snippet', videoId, order, maxResults: Math.min(100, max), textFormat: 'plainText' }, 6 * H);
    return {
      disabled: false,
      comments: (r.items ?? []).map((it: any) => {
        const c = it.snippet?.topLevelComment?.snippet ?? {};
        return {
          id: it.id,
          author: c.authorDisplayName ?? '',
          authorAvatar: c.authorProfileImageUrl ?? '',
          text: wellFormed(c.textDisplay ?? c.textOriginal ?? ''),
          likes: +(c.likeCount ?? 0),
          replies: +(it.snippet?.totalReplyCount ?? 0),
          publishedAt: c.publishedAt,
          updated: c.updatedAt && c.updatedAt !== c.publishedAt,
        };
      }),
    };
  } catch (e) {
    if (e instanceof YTError && (e.reason === 'commentsDisabled' || e.status === 403)) return { disabled: true, comments: [] };
    throw e;
  }
}
