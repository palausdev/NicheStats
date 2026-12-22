# NicheStats — guía para Claude Code

Plataforma **local** (un solo usuario) para investigar YouTube: Niche Finder, análisis de canales y outliers, paneles de competencia tipo Miro, proyectos con Kanban de contenido y ficha de vídeo con historial. Toda la interfaz y los textos están en **español**.

Lee también `AGENTS.md` (instrucciones de Astro) y las skills de `.claude/skills/` antes de tocar sus áreas.

## Comandos

```bash
make setup        # primera instalación (Node 22, npm ci, .env)
make up           # levanta la app para probarla (skill levantar-app): comprueba, arranca o reutiliza y prueba rutas
make dev-bg       # arranca en segundo plano → http://localhost:4321  (usa siempre background)
make stop | make status | make logs
make check        # astro check: debe quedar en 0 errors antes de dar algo por terminado
make db-generate  # tras cambiar src/server/db/schema.ts
make doctor       # revisa .env, CLI de Claude y base de datos
```

Node 22 puede estar en `~/.local/node/bin` y no en el PATH: el Makefile lo añade solo; si usas `npx` directamente, antepone `export PATH="$HOME/.local/node/bin:$PATH"`.

## Stack

- **Astro 7** en modo servidor (`output: 'server'`, adaptador Node). Las páginas `.astro` solo montan una isla React (`client:load`; el lienzo usa `client:only="react"`).
- **Backend** = rutas de API de Astro en TypeScript (`src/pages/api/**`). La lógica vive en `src/server/**`.
- **React 19 + Tailwind 4 + shadcn/ui** (estilo `radix-nova`, tema oscuro propio en `src/styles/global.css`).
- **React Flow v13** (`@xyflow/react`) para los paneles. Ojo: en v13 `onNodesChange` recibe un changeset y no existe la prop `colorMode` (el modo oscuro va por la clase `.dark`).
- **Recharts** vía el componente `chart` de shadcn.
- **Postgres con Drizzle ORM**: PGlite embebido (`data/pg`) por defecto; Postgres real si hay `DATABASE_URL`.
- **YouTube Data API v3** como única fuente de datos (más RSS y comprobaciones de URL que no gastan cuota).
- **IA = CLI de Claude Code en headless (`claude -p`) con la sesión que el usuario tenga iniciada en él.** La app nunca pide, lee ni guarda credenciales de Claude (ni tokens ni `ANTHROPIC_API_KEY`). Es opcional: sin ella, todo lo demás debe seguir funcionando (`claudeLoggedIn()`).
- **App de escritorio (macOS)** con Electron: `desktop/main.cjs` arranca el servidor compilado en un proceso aparte y lo abre en una ventana. Cada usuario pone sus claves en el onboarding (`/bienvenida`).

## Mapa del código

| Ruta | Qué hay |
|---|---|
| `src/server/youtube.ts` | Cliente de la API (`yt()` con caché y contabilidad de cuota), RSS, detección de Shorts, comentarios, ficha completa |
| `src/server/sync.ts` | Sincronización incremental de canales, historial en segundo plano, vigilante cada 30 min |
| `src/server/analysis.ts` | Outliers, métricas de canal, puntuación de nichos, análisis de competencia, palabras clave |
| `src/server/services.ts` | Orquestación: `channelAnalysis`, `nicheSearch`, competidores, paneles, IA de paneles/canales; helpers `json`/`fail`/`body` |
| `src/server/ideaBoard.ts` | «Panel desde una idea»: búsquedas → filtro de relevancia con Claude → outliers → miniaturas → panel en mapa |
| `src/server/projects.ts` | Proyectos, Kanban, estilos de miniatura, ideas con IA |
| `src/server/videoDetail.ts` | Ficha de vídeo, seguimiento, cambios de miniatura, resumen de comentarios |
| `src/server/discover.ts` | «Outliers del día» y clasificación de canales (faceless / presentador / medio, guardada en `channels.kind`) |
| `src/lib/boardLayout.ts` | Algoritmo de «Organizar» del panel (mapa, tamaños reales, sin solapes) |
| `src/lib/niches.ts` | Categorías de nichos (chips rápidos y feed del día) |
| `src/server/repo.ts` | Acceso a datos (canales, vídeos, paneles, búsquedas) y detección de cambios de título/descripción/tags |
| `src/server/store.ts` | Ajustes, cuota diaria y caché de respuestas de la API |
| `src/server/claude.ts` | `askClaude()`, `parseJsonReply()` y `claudeLoggedIn()` (se lo pregunta a `claude auth status`) |
| `src/server/env.ts` | `env()`, `isDesktop()` y `dataDir()`: configuración leída al ejecutar |
| `src/server/setup.ts` | Onboarding (comprobar y guardar la clave de YouTube) y aviso de versiones nuevas (`checkUpdate`) |
| `desktop/`, `scripts/desktop-build.mjs` | App de escritorio: proceso principal de Electron, pantalla de carga, configuración de electron-builder y script de compilación |
| `desktop/build/icon.svg`, `public/favicon.svg`, `scripts/make-icons.mjs` | Logo «NS» (Jost Bold en trazos). Tras cambiar los SVG, `make icons` regenera el `.icns` y los favicons |
| `src/server/db/` | `schema.ts`, migraciones SQL generadas, conexión (`index.ts`) |
| `src/lib/` | Tipos compartidos (`types.ts`), formato de números/fechas, utilidades de texto Unicode, `api()` del cliente, `openVideo()` |
| `src/components/` | `app/` (layout, compartidos), `niche/`, `channel/`, `board/` (lienzo y nodos), `projects/`, `video/` (ficha) |
| `.claude/agents/investigador-nichos.md`, `.claude/skills/investigar-nicho/` | Agente y skill para investigar con los datos de la app. `ns.mjs` resume la API local: si cambias la forma de `/api/niche`, `/api/channel`, `/api/discover`, `/api/projects` o `/api/status`, actualízalo |
| `docs/capturas/` | Imágenes del README, hechas con canales públicos |

## Reglas del proyecto

1. **Cuota de YouTube (10.000 unidades/día).** `search.list` cuesta 100; `channels/videos/playlistItems/commentThreads` cuestan 1. Antes de añadir llamadas, reutiliza lo guardado en Postgres y la caché. No hagas búsquedas en bucles. Explica el coste en la interfaz cuando una acción gaste más de unas pocas unidades. Ver la skill `youtube-data`.
2. **Todo lo que se pide a la API se guarda** (canales, vídeos, búsquedas). Las visitas repetidas deben salir de la base de datos.
3. **Cambios de esquema** solo con Drizzle: edita `schema.ts` → `make db-generate` → reinicia. Nunca edites migraciones ya generadas. Ver la skill `db-change`.
4. **Claves y rutas en tiempo de ejecución**: lee variables con `env('X')` de `src/server/env.ts`, nunca con `import.meta.env.X`, porque Vite incrusta esos valores al compilar y la app de escritorio llevaría dentro las claves de quien la compila. Las rutas de datos van con `dataDir()`, nunca con `process.cwd()`.
5. **Texto hacia jsonb**: pasa por `deepWellFormed()` (Postgres rechaza medios emojis). Para recortar texto usa `truncate()` de `src/lib/text.ts`, nunca `.slice()` sobre texto de usuario.
6. **IA**: usa `askClaude()` con prompts en español que pidan «SOLO un JSON» y parsea con `parseJsonReply()`. Para que Claude vea imágenes, descárgalas a una carpeta temporal y pásale `tools: ['Read'], cwd`. Ver la skill `claude-ai`.
7. **PGlite solo admite un proceso**: no abras `data/pg` desde scripts mientras el servidor está en marcha. Para inspeccionar datos usa la API.
8. **Errores de API**: las rutas devuelven `json(data)` o `fail(e)`; los mensajes son en español y entendibles por el usuario.
9. **No inventes datos.** Si algo no se puede saber (p. ej. el historial anterior a que un vídeo entre en seguimiento), dilo en la interfaz.

## Convenciones de interfaz

- Componentes de `src/components/ui` (shadcn). Para añadir uno: `npx shadcn@latest add <componente>`.
- Paleta de gráficas validada (modo oscuro): `--chart-1 #3987e5`, `--chart-2 #d95926` (outliers), `--chart-3 #199e70`, `--chart-4 #c98500`, `--chart-5 #d55181`.
- Números con `num()` (1,2K · 45,3M · 4,8B), multiplicadores con `mult()` y `ScoreBadge`, fechas con `ago()`/`date()`.
- **Fotos de perfil** siempre con `ChannelAvatar` (YouTube devuelve 429 si la imagen lleva Referer; el layout pone `referrer=no-referrer`).
- **Miniaturas**: un clic abre la ficha del vídeo con `openVideo(id)`. El título es el que enlaza a YouTube.
- **Paneles laterales (Sheet)**: el ancho se cambia con `data-[side=right]:w-full data-[side=right]:sm:max-w-…`; las clases sin el prefijo no pisan las del componente.
- **SSR**: las islas se renderizan también en el servidor. No uses `window`/`location` fuera de `useEffect` (o protégelo con `typeof window`).
- Las acciones largas (IA, paneles desde una idea) muestran progreso; los trabajos largos van en segundo plano y se consultan por sondeo (ver `ideaBoard.ts` y `/api/jobs/[id]`).

## Verificar un cambio

1. `make check` → 0 errors.
2. Levanta la app con la skill `levantar-app` (`make up`) y prueba la pantalla en el navegador. Para el arrastrar y soltar nativo, lanza `DragEvent` desde JS: el ratón simulado no lo dispara.
3. Si tocaste la API, pruébala con `curl` (ver la skill `run-app`).

## Ramas y worktrees

- Cada funcionalidad va en `feature/…` (normalmente en un worktree de `.claude/worktrees/`) con **PR contra `main`**.
- Para probar un worktree mientras la app principal sigue en 4321: copia `data/pg` y `.env` al worktree y arranca con `NF_NO_MONITOR=1 PORT=4322 .claude/skills/levantar-app/levantar.sh --smoke` (`NF_NO_MONITOR=1` apaga el vigilante para no gastar cuota por duplicado).
- **Nunca enlaces `node_modules`** del checkout principal con `npm ci` en marcha: lo vaciaría. El script de levantar se salta `npm ci` si es un enlace, pero lo más seguro es instalar dependencias propias en el worktree.

## Variables de entorno (`.env`)

`YOUTUBE_API_KEY` (obligatoria) · `CLAUDE_BIN` (opcional) · `DATABASE_URL` (opcional). `.env` y `data/` nunca se suben al repositorio. Las claves guardadas en Ajustes tienen prioridad sobre las de `.env`.

La app de escritorio no usa `.env`. Su proceso principal pasa `NF_DESKTOP=1`, `NF_DATA_DIR`, `NF_MIGRATIONS_DIR`, `NF_APP_VERSION` y `NF_UPDATE_REPO` al servidor.

## App de escritorio

- `make desktop` compila y abre la app sin empaquetar. `make desktop-dist` genera los `.dmg` en `release/`, sin firmar.
- El servidor se compila en un solo bundle minificado (`NF_DESKTOP_BUILD=1` en `astro.config.mjs`) y solo lleva como dependencias `@electric-sql/pglite` y `pg`. Si añades una dependencia que no se puede empaquetar, añádela a `ssr.external` y a las dependencias que escribe `scripts/desktop-build.mjs`.
- La app se llama «NicheStats Open» (`desktop/electron-builder.yml`). Avisa de versiones nuevas solo si `UPDATE_REPO` de `desktop/main.cjs` apunta a un repositorio con «Releases».
- Para probar el servidor de escritorio sin Electron: `cd desktop/app && ELECTRON_RUN_AS_NODE=1 NF_DESKTOP=1 NF_DATA_DIR=<carpeta> NF_MIGRATIONS_DIR=$PWD/migrations PORT=47399 ../../node_modules/.bin/electron dist/server/entry.mjs`.
