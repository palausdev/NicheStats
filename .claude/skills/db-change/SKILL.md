---
name: db-change
description: Cambiar la base de datos de NicheStats (Postgres con Drizzle, PGlite embebido o Docker) — añadir tablas o columnas, generar migraciones, escribir funciones de acceso y guardar JSON sin romper Unicode. Úsala siempre que haya que tocar src/server/db/schema.ts o guardar datos nuevos.
---

# Cambios en la base de datos

## Flujo

1. Edita `src/server/db/schema.ts` (Drizzle `pg-core`). Usa los helpers `ts()` (timestamp con zona) y `big()` (bigint como number).
2. `make db-generate` → crea `src/server/db/migrations/000N_<nombre>.sql` y actualiza `meta/`. Revisa el SQL generado.
3. Reinicia el servidor (`make stop && make dev-bg`): `getDb()` aplica las migraciones pendientes al arrancar, con PGlite y con Postgres real.
4. Nunca edites ni borres migraciones ya generadas: crea una nueva.

## Acceso a datos

- La conexión es `await getDb()` (`src/server/db/index.ts`). Es única por proceso y sobrevive a las recargas de Vite.
- Pon las consultas en `src/server/repo.ts` (o en el módulo de su dominio, p. ej. `projects.ts`) y convierte las filas a los tipos de `src/lib/types.ts`, con fechas en ISO.
- Antes de insertar en columnas `jsonb` o `text` con contenido de YouTube o de la IA, aplica `deepWellFormed()` (`src/lib/text.ts`): Postgres rechaza los surrogates sueltos (medio emoji) dentro de JSON.
- Upserts: `insert(...).values(...).onConflictDoUpdate({ target, set })`. En lote usa `sql\`excluded.columna\``.
- Orden en el Kanban: `position` real; para insertar entre dos tarjetas usa `between(prev, next)` (`Kanban.tsx`).

## PGlite

- Postgres de verdad compilado a WASM, datos en `data/pg`. **Solo un proceso** puede abrirlo: no lances scripts contra `data/pg` mientras corre el servidor. Para mirar datos usa la API o para el servidor antes.
- Para pasar a Postgres en Docker: `make db-up` y `DATABASE_URL=postgres://nichefinder:nichefinder@localhost:5432/nichefinder` en `.env`. Las migraciones se aplican solas. Los datos de PGlite no se copian automáticamente.
- `make db-reset CONFIRM=1` borra `data/pg` y `data/thumbs`. Pide confirmación al usuario antes: se pierden canales, búsquedas, paneles y proyectos.

## Tablas

`channels`, `videos`, `channel_snapshots`, `video_snapshots`, `niche_searches`, `boards`, `projects`, `content_items`, `tracked_videos`, `video_changes`, `settings`, `quota`, `api_cache`.
