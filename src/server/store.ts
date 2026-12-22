// Ajustes, cuota y caché de la API, guardados en Postgres.
import crypto from 'node:crypto';
import { and, eq, gte, sql } from 'drizzle-orm';
import { getDb, schema as s } from './db';
import { env } from './env';

export const uid = () => crypto.randomUUID().slice(0, 12);

// ---------- Ajustes
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb();
  const [r] = await db.select().from(s.settings).where(eq(s.settings.key, key));
  return (r?.value as T) ?? fallback;
}
export async function setSetting(key: string, value: unknown) {
  const db = await getDb();
  if (value === undefined || value === null || value === '') await db.delete(s.settings).where(eq(s.settings.key, key));
  else await db.insert(s.settings).values({ key, value }).onConflictDoUpdate({ target: s.settings.key, set: { value } });
}

export async function getYoutubeKey(): Promise<string | undefined> {
  return (await getSetting<string | undefined>('youtubeApiKey', undefined)) || env('YOUTUBE_API_KEY');
}

// ---------- Cuota (el día de cuota de YouTube se reinicia a medianoche hora del Pacífico)
export function quotaDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(d);
}
export async function addQuota(units: number) {
  const db = await getDb();
  await db
    .insert(s.quota)
    .values({ day: quotaDay(), units })
    .onConflictDoUpdate({ target: s.quota.day, set: { units: sql`${s.quota.units} + ${units}` } });
}
export async function quotaToday() {
  const db = await getDb();
  const [r] = await db.select().from(s.quota).where(eq(s.quota.day, quotaDay()));
  return r?.units ?? 0;
}

// ---------- Caché de respuestas de la API
export async function cacheGet<T>(key: string, ttlMs: number): Promise<T | undefined> {
  const db = await getDb();
  const where = ttlMs === Infinity ? eq(s.apiCache.key, key) : and(eq(s.apiCache.key, key), gte(s.apiCache.at, new Date(Date.now() - ttlMs)));
  const [r] = await db.select({ value: s.apiCache.value }).from(s.apiCache).where(where);
  return r?.value as T | undefined;
}
export async function cacheSet(key: string, value: unknown) {
  const db = await getDb();
  const at = new Date();
  await db.insert(s.apiCache).values({ key, value, at }).onConflictDoUpdate({ target: s.apiCache.key, set: { value, at } });
}
export async function cacheClear() {
  const db = await getDb();
  const r = await db.delete(s.apiCache).returning({ key: s.apiCache.key });
  return r.length;
}

export async function dbStats() {
  const db = await getDb();
  const count = async (t: any) => Number((await db.select({ n: sql<number>`count(*)` }).from(t))[0].n);
  const size: any = await db.execute(sql`select pg_database_size(current_database()) as bytes`);
  return {
    channels: await count(s.channels),
    videos: await count(s.videos),
    searches: await count(s.nicheSearches),
    cache: await count(s.apiCache),
    bytes: Number(size.rows?.[0]?.bytes ?? 0),
  };
}
