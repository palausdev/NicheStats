# NicheStats

Plataforma **local** para crear y hacer crecer canales de YouTube faceless: encuentra nichos, analiza canales y sus outliers, vigila a tu competencia en paneles tipo Miro, genera ideas y fórmulas de miniatura con IA y organiza tu contenido en un Kanban por canal.

Funciona en tu ordenador, con tu clave de **YouTube Data API v3** y, si quieres IA, tu **plan de Claude** (opcional, sin clave de API). Todo se guarda en un **Postgres** local, así que lo que ya consultaste no vuelve a gastar cuota.

## Qué incluye

- **Outliers del día** (al entrar en el Niche Finder): vídeos largos de los últimos 3 días que están explotando en Historia, Motor, Finanzas, True crime y Naturaleza (configurable), **solo de canales faceless**. En 7 idiomas: español, inglés, portugués, italiano, francés, alemán y japonés. Claude clasifica cada canal (faceless, con presentador o medio) una sola vez y se guarda; sin IA solo se quitan los medios evidentes. Destacados: canales nuevos (menos de 1 año) y grandes canales faceless (+100K). Se genera cuando lo pides, o solo una vez al día si lo activas (≈1.000 unidades).
- **Niche Finder**: chips de **nichos rápidos** y puntuación 0-100 de un tema (demanda, oportunidad para canales pequeños, canales nuevos con tracción y competencia), filtrando por **vídeos largos, 4-20 min, +20 min o Shorts**. Muestra vídeos outlier (vistas frente a suscriptores), canales, un mapa de vistas frente a subs, palabras clave y búsquedas relacionadas. Historial de búsquedas guardado: repetir una búsqueda en 24 h cuesta 0.
- **Analizar canal**: el historial completo del canal guardado en la base de datos y explorador de todos sus vídeos (búsqueda, formato, orden, cuadrícula o tabla). Outliers frente a sus vídeos vecinos, vídeos nuevos de la semana, palabras clave que rinden, mejor día, hora y duración, patrones de título, competidores sugeridos y análisis con IA.
- **Ficha de vídeo** (clic en cualquier miniatura): estadísticas, multiplicador frente a su canal, gráficas de vistas acumuladas y ganadas por día, **historial de cambios** de título, descripción, tags y miniatura (con el antes y el después), comentarios con **resumen de la audiencia con IA**, tags, descripción y descarga de la miniatura en máxima calidad.
- **Paneles de competencia** (lienzo infinito): canales, vídeos, notas, textos, marcos y conexiones. **Organizar** coloca todo el panel en formato mapa (objetivo en el centro, competidores alrededor con sus vídeos, notas e ideas a los lados) y se puede deshacer. Análisis de «dónde tirar» y **estrategia con IA** que se añade al panel como un bloque de tarjetas: diagnóstico, formato y cadencia, qué evitar y un ángulo por columna con sus ideas de vídeo.
- **Panel desde una idea**: describes tu idea y eliges el formato. Claude busca el nicho con el Niche Finder, **filtra los competidores que de verdad encajan**, **estudia las miniaturas reales** de sus outliers y monta un mapa con referente, competidores, outliers, fórmulas de miniatura, ideas de vídeo y un plan para empezar en faceless.
- **Proyectos** (uno por canal): tu canal vinculado y vigilado; **Kanban** (Ideas → Guion → Edición → Preparado → Subido) con arrastrar y soltar; **vista semanal** para programar; paneles del proyecto; estilos de miniatura, **ideas con IA** y detección de los vídeos que ya has publicado.
- **Vigilante**: cada 30 min detecta vídeos nuevos de tus canales (por RSS, gratis) y actualiza los vídeos que sigues.

## Requisitos

- macOS o Linux con `make`, `curl` y `git`.
- **Node.js 22+**: si no lo tienes, `make node` lo instala en `~/.local/node` sin sudo.
- Una **clave de YouTube Data API v3** ([Google Cloud Console](https://console.cloud.google.com/apis/library/youtube.googleapis.com) → habilitar la API → Credenciales → Crear clave de API).
- Opcional, para la IA: **Claude Code** y un plan de Claude de pago (Pro, Max, Ultra, Team o Enterprise). No hace falta clave de API.
- Opcional: **Docker**, si prefieres un Postgres en contenedor al embebido.

## Puesta en marcha

```bash
git clone https://github.com/palausdev/NicheStats.git
cd NicheStats
make setup            # comprueba Node, instala dependencias y crea .env
```

1. Abre `.env` y pon tu clave: `YOUTUBE_API_KEY=AIza…`
2. Para la IA (opcional), instala Claude Code e [inicia sesión con tu plan](#ia-con-tu-plan-de-claude): `make claude-login`.
3. Arranca:

```bash
make dev              # http://localhost:4321
```

`make doctor` revisa que todo esté bien configurado. `make` sin argumentos lista todos los comandos.

### Comandos

| Comando | Qué hace |
|---|---|
| `make setup` | Primera instalación (Node, `npm ci`, `.env`, carpetas de datos) |
| `make node` | Instala Node 22 LTS oficial en `~/.local/node` (verifica el checksum) |
| `make up` | Levanta la app para probarla: comprueba Node, dependencias y `.env`, arranca o reutiliza el servidor y prueba las rutas |
| `make doctor` | Revisa la clave de YouTube, la sesión de Claude Code y la base de datos |
| `make claude-login` | Inicia sesión en Claude Code con tu plan |
| `make dev` / `make dev-bg` | Arranca en desarrollo (en primer plano o en segundo plano) |
| `make stop` · `make status` · `make logs` | Gestiona el servidor en segundo plano |
| `make check` | Comprueba los tipos (`astro check`) |
| `make build` · `make start` | Compila y arranca en modo producción |
| `make db-generate` | Genera una migración tras cambiar el esquema |
| `make db-up` · `make db-down` | Postgres 17 en Docker (opcional) |
| `make db-reset CONFIRM=1` | Borra la base de datos local (irreversible) |
| `make clean` | Borra compilados y dependencias (no toca tus datos) |

## Configuración (`.env`)

| Variable | Obligatoria | Para qué |
|---|---|---|
| `YOUTUBE_API_KEY` | Sí | YouTube Data API v3. También se puede poner desde **Ajustes** en la app |
| `CLAUDE_BIN` | No | Ruta al programa de Claude Code si no se detecta solo |
| `DATABASE_URL` | No | Postgres externo (p. ej. `make db-up`). Vacío = Postgres embebido en `data/pg` |

`.env` y `data/` están en `.gitignore`: tus claves y tus datos nunca se suben al repositorio.

## App de escritorio (macOS)

La misma app empaquetada con **Electron** para usarla sin terminal. Se llama **NicheStats Open** y cada persona pone sus propias claves.

- **Primera vez**: un tutorial paso a paso (`/bienvenida`) explica cómo crear la clave de YouTube en Google Cloud y cómo iniciar sesión en Claude Code con tu plan. La IA es opcional.
- **Datos y claves**: se guardan en `~/Library/Application Support/NicheStats Open` del Mac de cada uno. La app de escritorio no lee ningún `.env`.
- **Versiones nuevas**: si publicas instaladores en las «Releases» de un repositorio de GitHub, pon `usuario/repositorio` en `UPDATE_REPO` (`desktop/main.cjs`) y la app avisará cuando haya una más nueva. De serie está vacío y no busca nada.
- **Sin firmar (por ahora)**: sin cuenta de Apple Developer, macOS avisa de que es de un desarrollador no identificado. La primera vez se abre con **clic derecho → Abrir**, o desde Ajustes del Sistema → Privacidad y seguridad → «Abrir igualmente».

```bash
make desktop        # compila y abre la app sin empaquetar (para probarla)
make desktop-dist   # genera release/NicheStats-Open-<versión>-arm64.dmg y -x64.dmg
```

La compilación se hace sin claves en el entorno y **comprueba que ninguna clave de tu `.env` acaba dentro del paquete**. Si encuentra alguna, se para.

**Logo**: las letras «NS» están dibujadas con Jost Bold (licencia OFL) y ya pasadas a trazos, así que no hace falta la fuente. Los originales son `desktop/build/icon.svg` (icono de la app) y `public/favicon.svg` (barra lateral y pestaña). Si los cambias, `make icons` regenera `icon.icns`, `icon.png`, `favicon.ico` y `apple-touch-icon.png`.

## Cuota de YouTube

La API da **10.000 unidades al día**, que se reinician a medianoche en hora del Pacífico. La barra lateral muestra lo gastado.

| Acción | Coste aproximado |
|---|---|
| Búsqueda del Niche Finder (50 vídeos) | 102 (204 en «vídeos largos», que busca 4-20 min y +20 min) |
| Primera visita a un canal | ≈ 9, más 1 por cada 50 vídeos del historial |
| Volver a un canal o repetir una búsqueda en 24 h | 0 |
| Buscar vídeos nuevos de un canal | 0-1 (RSS) |
| Ficha de vídeo / comentarios | 1 / 1 |
| Panel desde una idea | 300-600 |
| Outliers del día (una vez al día) | ≈1.000 |

## IA con tu plan de Claude

Es opcional: sin ella funciona todo lo demás. La app usa **Claude Code**, el programa oficial de Anthropic, instalado en tu ordenador y con tu propio plan. No hace falta clave de API.

1. Instala Claude Code, si no lo tienes:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

2. Inicia sesión. Se abre el navegador: entra con la cuenta de Claude de tu plan y autoriza.

```bash
claude auth login
```

Ya está: no hay que copiar ninguna clave. La app lo detecta sola. `make claude-login` hace el paso 2 y encuentra Claude Code aunque no esté en el PATH.

- **Credenciales**: la app nunca pide, lee ni guarda tus credenciales de Claude. Solo ejecuta el programa `claude` de tu ordenador, que usa su propia sesión.
- **Gasto**: las funciones de IA consumen el uso de tu plan. Todas se lanzan con un botón. Si activas «Generarlo solo cada día» en los **Outliers del día** (apagado de serie), también clasifica canales nuevos una vez al día.
- **Privacidad**: a Claude se le envían los datos de YouTube que analiza (títulos, descripciones, métricas, comentarios, miniaturas) y los textos que escribes en tus paneles y proyectos.

## Cómo funciona por dentro

- **Astro 7** en modo servidor con React 19, Tailwind 4 y **shadcn/ui**. El backend son las rutas de API de Astro en TypeScript (`src/pages/api`), con la lógica en `src/server`.
- **Postgres con Drizzle ORM**: PGlite (Postgres compilado a WASM) por defecto, o un Postgres real con `DATABASE_URL`. Las migraciones se aplican solas al arrancar.
- **Sincronización**: la primera visita a un canal guarda 200 vídeos al momento y el resto del historial en segundo plano. Después solo se piden los vídeos nuevos (RSS) y las vistas que han cambiado.
- **Outlier de canal** = vistas ÷ mediana de los ~14 vídeos vecinos del mismo formato (largos y Shorts por separado). **Outlier de nicho** = vistas ÷ suscriptores del canal.
- **Shorts**: se detectan por duración y comprobando la URL `youtube.com/shorts/{id}` (sin cuota).
- **Historial de un vídeo**: YouTube no lo da. Cada vídeo que abres entra en seguimiento y la app guarda sus vistas cada 3 h y compara título, descripción, tags y la imagen de la miniatura.
- **IA**: el programa de Claude Code en modo no interactivo (`claude -p`), con tu plan. Para analizar miniaturas, las descarga y Claude las lee como imágenes.

## Estructura

```
src/
  pages/            páginas (.astro) y API (pages/api)
  components/       app · niche · channel · board · projects · video · ui (shadcn)
  server/           youtube · sync · analysis · services · ideaBoard · projects · videoDetail · setup · claude · env · repo · store
  server/db/        schema.ts, migraciones SQL y conexión (PGlite / Postgres)
  lib/              tipos compartidos y utilidades
.claude/skills/     skills para trabajar en el proyecto con Claude Code
CLAUDE.md           guía del proyecto para Claude Code
desktop/           app de escritorio: Electron (main.cjs) y empaquetado (electron-builder.yml)
scripts/           desktop-build.mjs (compila y empaqueta la app de escritorio)
Makefile            instalación y tareas
docker-compose.yml  Postgres 17 opcional
```

## Desarrollar con Claude Code

El repositorio incluye `CLAUDE.md` (arquitectura, reglas y convenciones) y skills en `.claude/skills/`:

- `levantar-app`: levanta la app en local con un script (comprobaciones, arranque o reutilización, resumen y prueba rápida).
- `run-app`: probar con curl y en el navegador, errores típicos.
- `youtube-data`: cómo pedir datos sin malgastar cuota.
- `db-change`: cambios de esquema y migraciones con Drizzle.
- `claude-ai`: funciones de IA con el plan de Claude.
- `new-feature`: receta para añadir una funcionalidad completa.

**Flujo de ramas**: cada cambio se desarrolla en su rama (`feature/…`) con PR contra `main`. Para probar un worktree a la vez que la app principal, arráncalo en otro puerto y sin vigilante (no gasta cuota por duplicado) con una copia de `data/pg`:

```bash
NF_NO_MONITOR=1 PORT=4322 .claude/skills/levantar-app/levantar.sh --smoke
```

## Problemas frecuentes

- **«Falta la clave de YouTube Data API»**: revisa `YOUTUBE_API_KEY` en `.env` y reinicia (`make stop && make dev-bg`).
- **«Cuota diaria agotada»**: espera al reinicio (medianoche, hora del Pacífico). Lo ya guardado se sigue viendo.
- **La IA dice que no hay sesión**: ha caducado o no la has iniciado. Ejecuta `make claude-login`.
- **`node: command not found`**: `make node`, o añade `export PATH="$HOME/.local/node/bin:$PATH"` a tu `~/.zshrc`.
- **Error con `data/pg`**: no abras la base de datos embebida desde dos procesos a la vez. Para empezar de cero: `make db-reset CONFIRM=1`.

## Contribuir

Las propuestas son bienvenidas: abre una issue para comentar el cambio o una pull request contra `main`. Antes de enviarla, `make check` debe quedar en 0 errores. No incluyas nunca `.env` ni `data/`.

## Licencia

Copyright (C) 2026 palausdev

NicheStats es software libre bajo la **GNU Affero General Public License, versión 3** ([LICENSE](LICENSE)). Puedes usarlo, modificarlo y compartirlo. Si distribuyes una versión modificada, o la ofreces a otras personas por internet, tienes que darles el código fuente con esta misma licencia. Se ofrece sin ninguna garantía.

NicheStats no está afiliado a YouTube, Google ni Anthropic.
