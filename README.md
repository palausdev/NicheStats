<div align="center">

<img src="public/favicon.svg" alt="Logo de NicheStats" width="88">

# NicheStats

**Encuentra nichos de YouTube con datos, estudia a tu competencia y planifica tus vídeos.**<br>
En tu ordenador, con tu clave de YouTube y, si quieres IA, tu plan de Claude.

[![Licencia AGPL-3.0](https://img.shields.io/badge/licencia-AGPL--3.0-ff5a1f)](LICENSE)
![Node 22+](https://img.shields.io/badge/Node-22%2B-199e70?logo=nodedotjs&logoColor=white)
![Astro 7](https://img.shields.io/badge/Astro-7-3987e5?logo=astro&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-3987e5?logo=react&logoColor=white)
[![Listo para Claude Code](https://img.shields.io/badge/Claude%20Code-listo-d95926)](#úsalo-con-agentes-de-claude)

[Empezar](#empezar) · [Qué hace](#qué-hace) · [Agentes de Claude](#úsalo-con-agentes-de-claude) · [Cuota](#cuota-de-youtube) · [Problemas frecuentes](#problemas-frecuentes)

<img src="docs/capturas/panel.webp" alt="Panel de competencia: un canal de referencia en el centro, sus competidores alrededor y los vídeos outlier de cada uno" width="100%">

</div>

## Por qué NicheStats

- **Decide con datos.** Puntúa un tema de 0 a 100 según su demanda, su competencia y si los canales pequeños consiguen despegar.
- **Encuentra lo que se sale de lo normal.** Detecta *outliers*: vídeos con muchas más vistas de las que les tocaban.
- **Todo es tuyo.** Datos y claves se quedan en tu ordenador. Sin cuentas, sin suscripción y sin telemetría propia.
- **No malgasta cuota.** Lo que consultas se guarda: volver a verlo cuesta 0 unidades.
- **La IA es opcional.** Usa Claude Code con tu plan, sin clave de API. Sin ella funciona todo lo demás.

## Empezar

Necesitas macOS o Linux con `git`, `make` y `curl`, y una **clave gratuita de YouTube Data API v3**. El tutorial de la app te enseña a crearla paso a paso.

```bash
git clone https://github.com/palausdev/NicheStats.git
cd NicheStats
make setup
make dev
```

Abre **http://localhost:4321/bienvenida** y sigue el tutorial: pega tu clave de YouTube y, si quieres, activa la IA.

> [!TIP]
> ¿No tienes Node 22 o superior? `make node` lo instala en tu carpeta de usuario, sin `sudo`. Y `make doctor` te dice qué falta.

¿Prefieres que lo haga un agente? Mira [Instálalo con Claude](#instálalo-con-claude).

## Qué hace

### 🔎 Niche Finder

Escribe un tema y obtén una puntuación con sus motivos, los vídeos que más destacan, los canales, un mapa de vistas frente a suscriptores y las palabras clave que se repiten. Filtra por idioma, duración, periodo y Shorts.

<img src="docs/capturas/niche.webp" alt="Niche Finder: el nicho «mitología griega» con 79 puntos sobre 100 y sus vídeos outlier" width="100%">

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/mapa.webp" alt="Mapa de vistas del vídeo frente a suscriptores del canal" width="100%"><br><sub><b>Mapa</b>: arriba a la izquierda, canales pequeños con muchas vistas</sub></td>
    <td width="50%"><img src="docs/capturas/outliers-dia.webp" alt="Outliers del día en la categoría Naturaleza" width="100%"><br><sub><b>Outliers del día</b>: lo que está despegando, en 7 idiomas</sub></td>
  </tr>
</table>

Los **outliers del día** reúnen vídeos largos de los últimos 3 días en español, inglés, portugués, italiano, francés, alemán y japonés. Con IA, Claude distingue los canales *faceless* de los que tienen presentador.

### 📈 Analizar canal

Pega un `@handle` o una URL y tendrás su historial, sus outliers frente a los vídeos vecinos, el ritmo de publicación, las palabras, días y duraciones que mejor le funcionan y una estimación de vistas e ingresos.

<img src="docs/capturas/canal.webp" alt="Análisis de un canal: métricas, gráfica de vistas por vídeo y qué le funciona" width="100%">

### 🎬 Ficha de vídeo

Haz clic en cualquier miniatura para ver sus cifras frente a lo normal en su canal. Desde ese momento, la app sigue el vídeo y guarda sus vistas y los cambios de título, descripción, etiquetas y miniatura. También resume los comentarios con IA.

<img src="docs/capturas/ficha.webp" alt="Ficha de vídeo con vistas, engagement, multiplicador frente a su canal y vídeos parecidos" width="100%">

### 🗺️ Paneles de competencia

Un lienzo infinito con canales, vídeos, notas y conexiones. Lo puedes montar a mano o **desde una idea**: la describes y la app busca el nicho, elige a los competidores que encajan, estudia sus miniaturas y te deja un mapa con fórmulas e ideas.

<img src="docs/capturas/panel-analisis.webp" alt="Panel con el análisis de competencia abierto: temas con tracción, duración y mejor día para publicar" width="100%">

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/panel-formulas.webp" alt="Fórmulas de miniatura sacadas de los outliers" width="100%"><br><sub><b>Fórmulas de miniatura</b> sacadas de outliers reales</sub></td>
    <td width="50%"><img src="docs/capturas/panel-ideas.webp" alt="Ideas de vídeo con título, enfoque y miniatura" width="100%"><br><sub><b>Ideas de vídeo</b> con enfoque, miniatura e inspiración</sub></td>
  </tr>
</table>

### 🗂️ Proyectos

Un proyecto por canal, con un **Kanban** de la idea a la publicación, **calendario** semanal, ideas con IA y aviso de los vídeos que ya has publicado.

<img src="docs/capturas/kanban.webp" alt="Kanban de un proyecto con las columnas Ideas, Guion, Edición, Preparado y Subido" width="100%">

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/calendario.webp" alt="Calendario semanal de publicaciones" width="100%"><br><sub><b>Calendario</b>: arrastra cada vídeo a su día</sub></td>
    <td width="50%"><img src="docs/capturas/video-proyecto.webp" alt="Página de un vídeo con su siguiente paso y su miniatura" width="100%"><br><sub><b>Cada vídeo</b>, con su siguiente paso, miniatura y notas</sub></td>
  </tr>
</table>

### 🏠 Inicio

Tus canales de un vistazo: vistas de los vídeos nuevos, suscriptores y outliers de los últimos 7, 28 o 90 días.

<img src="docs/capturas/inicio.webp" alt="Pantalla de inicio con el resumen de los canales vinculados a proyectos" width="100%">

<sub>Capturas hechas con datos públicos de YouTube del 22 de diciembre de 2026. «Canal de ejemplo» usa el canal público NASA en Español solo como muestra. Las miniaturas y los nombres pertenecen a sus autores, que no tienen relación con NicheStats.</sub>

## Úsalo con agentes de Claude

El repositorio viene preparado para [Claude Code](https://code.claude.com/docs/en/setup): incluye instrucciones, skills y un agente que investiga con los datos de la app.

### Instálalo con Claude

Abre `claude` en la carpeta donde quieras el proyecto y pega esto:

```text
Clona https://github.com/palausdev/NicheStats, entra en la carpeta y lee README.md y CLAUDE.md.
Instálalo con `make setup`, levántalo con `make up` y comprueba que /api/status responde.
No me pidas claves por el chat: dime dónde tengo que ponerlas yo.
```

### Investiga nichos hablando

Con la app en marcha, abre `claude` dentro de `NicheStats` y pide lo que necesites:

```text
@agent-investigador-nichos ¿merece la pena un canal de mitología griega en español?
```

```text
/investigar-nicho compara «historia de Roma» con «mitología nórdica» y dime cuál tiene más hueco
```

```text
Analiza @kurzgesagt, busca qué tienen en común sus outliers y guárdame 3 ideas en mi proyecto
```

El agente responde con un veredicto, pruebas enlazadas, referentes, ideas y riesgos. Este es un resumen de una respuesta real:

> **Sí, con un formato claro: 79/100, «Muy buena oportunidad».** Mediana de 41,2 mil vistas en 100 vídeos de 63 canales, con solo un 4 % de canales grandes. 26 canales de menos de un año ya tienen tracción.
>
> **Riesgo:** la muestra mezcla algún vídeo en otros idiomas y las muertes de dioses y villanos ya se repiten mucho.

También funciona sin conversación, para tus propios scripts:

```bash
claude -p --agent investigador-nichos --allowedTools "Bash(node .claude/skills/investigar-nicho/ns.mjs *)" -- "¿Qué nicho de mi historial tiene más hueco?"
```

> [!NOTE]
> Hablar con el agente consume uso de tu plan de Claude, y cada búsqueda nueva, cuota de YouTube. El agente tiene la instrucción de no pasar de 3 búsquedas nuevas por encargo y de no guardar ideas si no se lo pides.

### Qué incluye

| Pieza | Para qué sirve |
|---|---|
| [`investigador-nichos`](.claude/agents/investigador-nichos.md) (agente) | Investiga aparte y devuelve un informe corto |
| [`/investigar-nicho`](.claude/skills/investigar-nicho/SKILL.md) | Consulta nichos, canales y outliers, y guarda ideas |
| [`/levantar-app`](.claude/skills/levantar-app/SKILL.md) | Comprueba, arranca y abre la app |
| [`/run-app`](.claude/skills/run-app/SKILL.md) | Prueba la API y la interfaz, y diagnostica errores |
| [`/new-feature`](.claude/skills/new-feature/SKILL.md) | Receta para añadir una función completa |
| [`/youtube-data`](.claude/skills/youtube-data/SKILL.md) | Cómo pedir datos sin malgastar cuota |
| [`/db-change`](.claude/skills/db-change/SKILL.md) | Cambios de esquema y migraciones |
| [`/claude-ai`](.claude/skills/claude-ai/SKILL.md) | Funciones de IA dentro de la app |
| [`CLAUDE.md`](CLAUDE.md) · [`AGENTS.md`](AGENTS.md) | Arquitectura, reglas y convenciones |

<details>
<summary><b>🤖 Si eres un agente, lee esto</b></summary>

1. **Instalar:** `make setup`. Si falta Node 22, ejecuta antes `make node`.
2. **Claves:** `YOUTUBE_API_KEY` la pone la persona, en `.env` o en `/bienvenida`. No la pidas por el chat, no la escribas y no leas `.env`.
3. **Arrancar:** `make up` levanta el servidor en segundo plano en el puerto 4321. No uses `make dev`: se queda en primer plano.
4. **Comprobar:** `curl -s localhost:4321/api/status` debe devolver `"hasYoutubeKey":true`.
5. **Consultar datos:** `node .claude/skills/investigar-nicho/ns.mjs` lista las órdenes y lo que cuesta cada una.
6. **Cuota:** hay 10.000 unidades al día. Mira primero lo guardado y no hagas búsquedas en bucle.
7. **Base de datos:** no abras `data/pg` con el servidor en marcha, porque solo admite un proceso.
8. **Cambiar código:** lee `CLAUDE.md`, trabaja en una rama `feature/…` y deja `make check` en 0 errores.

</details>

## Activa la IA con tu plan de Claude

Es opcional. Necesitas un plan de pago (Pro, Max, Ultra, Team o Enterprise) y **Claude Code** instalado:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

Inicia sesión con la cuenta de tu plan:

```bash
claude auth login
```

La app detecta la sesión sola: no hay que copiar ninguna clave.

- **Credenciales**: la app nunca pide, lee ni guarda tus credenciales de Claude. Solo ejecuta el programa `claude` de tu ordenador, que usa su propia sesión.
- **Gasto**: las funciones de IA consumen el uso de tu plan. Todas se lanzan con un botón. Si activas «Generarlo solo cada día» en los **Outliers del día** (apagado de serie), también clasifica canales nuevos una vez al día.
- **Privacidad**: a Claude se le envían los datos de YouTube que analiza (títulos, descripciones, métricas, comentarios, miniaturas) y los textos que escribes en tus paneles y proyectos.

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

## Configuración y comandos

<details>
<summary><b>Variables de <code>.env</code></b></summary>

| Variable | Obligatoria | Para qué |
|---|---|---|
| `YOUTUBE_API_KEY` | Sí | YouTube Data API v3. También se puede poner desde **Ajustes** en la app |
| `CLAUDE_BIN` | No | Ruta al programa de Claude Code si no se detecta solo |
| `DATABASE_URL` | No | Postgres externo (p. ej. `make db-up`). Vacío = Postgres embebido en `data/pg` |

`.env` y `data/` están en `.gitignore`: tus claves y tus datos nunca se suben al repositorio.

</details>

<details>
<summary><b>Todos los comandos</b></summary>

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

</details>

<details>
<summary><b>App de escritorio para macOS</b></summary>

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

</details>

<details>
<summary><b>Cómo funciona por dentro</b></summary>

- **Astro 7** en modo servidor con React 19, Tailwind 4 y **shadcn/ui**. El backend son las rutas de API de Astro en TypeScript (`src/pages/api`), con la lógica en `src/server`.
- **Postgres con Drizzle ORM**: PGlite (Postgres compilado a WASM) por defecto, o un Postgres real con `DATABASE_URL`. Las migraciones se aplican solas al arrancar.
- **Sincronización**: la primera visita a un canal guarda 200 vídeos al momento y el resto del historial en segundo plano. Después solo se piden los vídeos nuevos (RSS) y las vistas que han cambiado.
- **Outlier de canal** = vistas ÷ mediana de los ~14 vídeos vecinos del mismo formato (largos y Shorts por separado). **Outlier de nicho** = vistas ÷ suscriptores del canal.
- **Shorts**: se detectan por duración y comprobando la URL `youtube.com/shorts/{id}` (sin cuota).
- **Historial de un vídeo**: YouTube no lo da. Cada vídeo que abres entra en seguimiento y la app guarda sus vistas cada 3 h y compara título, descripción, tags y la imagen de la miniatura.
- **IA**: el programa de Claude Code en modo no interactivo (`claude -p`), con tu plan. Para analizar miniaturas, las descarga y Claude las lee como imágenes.

```
src/
  pages/            páginas (.astro) y API (pages/api)
  components/       app · niche · channel · board · projects · video · ui (shadcn)
  server/           youtube · sync · analysis · services · ideaBoard · projects · videoDetail · claude…
  server/db/        esquema, migraciones y conexión (PGlite o Postgres)
  lib/              tipos compartidos y utilidades
.claude/            agente y skills para Claude Code
desktop/            app de escritorio (Electron)
docs/capturas/      imágenes de este README
```

</details>

## Problemas frecuentes

- **«Falta la clave de YouTube Data API»**: revisa `YOUTUBE_API_KEY` en `.env` y reinicia (`make stop && make dev-bg`).
- **«Cuota diaria agotada»**: espera al reinicio (medianoche, hora del Pacífico). Lo ya guardado se sigue viendo.
- **La IA dice que no hay sesión**: ha caducado o no la has iniciado. Ejecuta `make claude-login`.
- **`node: command not found`**: `make node`, o añade `export PATH="$HOME/.local/node/bin:$PATH"` a tu `~/.zshrc`.
- **Error con `data/pg`**: no abras la base de datos embebida desde dos procesos a la vez. Para empezar de cero: `make db-reset CONFIRM=1`.

## Contribuir

Las propuestas son bienvenidas: abre una issue para comentar el cambio o una pull request contra `main` desde una rama `feature/…`. Antes de enviarla, `make check` debe quedar en 0 errores. No incluyas nunca `.env` ni `data/`.

## Licencia

Copyright (C) 2026 palausdev

NicheStats es software libre bajo la **GNU Affero General Public License, versión 3** ([LICENSE](LICENSE)). Puedes usarlo, modificarlo y compartirlo. Si distribuyes una versión modificada, o la ofreces a otras personas por internet, tienes que darles el código fuente con esta misma licencia. Se ofrece sin ninguna garantía.

NicheStats no está afiliado a YouTube, Google ni Anthropic.
