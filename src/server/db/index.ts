// Conexión a Postgres:
//  - Sin DATABASE_URL → PGlite (Postgres embebido, datos en data/pg). No hace falta instalar nada.
//  - Con DATABASE_URL  → Postgres real (p. ej. el contenedor de docker-compose.yml).
// Las migraciones (src/server/db/migrations) se aplican solas al arrancar.
import path from 'node:path';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import * as schema from './schema';
import { dataDir, env } from '../env';

export type DB = ReturnType<typeof drizzlePglite<typeof schema>>;

// En la app de escritorio las migraciones van dentro del paquete y los datos en la carpeta de la app
const MIGRATIONS = process.env.NF_MIGRATIONS_DIR || path.resolve(process.cwd(), 'src/server/db/migrations');
const DATA_DIR = dataDir('pg');

// Una sola instancia aunque Vite recargue módulos en desarrollo
const g = globalThis as unknown as { __nfDb?: Promise<{ db: DB; kind: 'pglite' | 'postgres' }> };

async function init(): Promise<{ db: DB; kind: 'pglite' | 'postgres' }> {
  const url = env('DATABASE_URL');
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 10 });
    const db = drizzlePg({ client: pool, schema }) as unknown as DB;
    await migratePg(db as any, { migrationsFolder: MIGRATIONS });
    console.log('[db] Postgres conectado (DATABASE_URL)');
    return { db, kind: 'postgres' };
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const client = new PGlite(DATA_DIR);
  await client.waitReady;
  const db = drizzlePglite({ client, schema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS });
  // Al cerrar (p. ej. al salir de la app de escritorio) se cierra PGlite para no dejar los datos a medias
  process.once('SIGTERM', () => {
    client.close().finally(() => process.exit(0));
  });
  console.log('[db] PGlite listo en data/pg');
  return { db, kind: 'pglite' };
}

export function getDb(): Promise<DB> {
  g.__nfDb ??= init().catch((e) => {
    g.__nfDb = undefined; // permite reintentar en la siguiente petición
    console.error('[db] Error al iniciar la base de datos', e);
    throw e;
  });
  return g.__nfDb.then((r) => r.db);
}

export async function dbKind() {
  await getDb();
  return (await g.__nfDb!).kind;
}

export { schema };
