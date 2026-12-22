---
name: youtube-data
description: Cómo obtener datos de YouTube en NicheStats sin malgastar la cuota de la Data API v3 — cliente yt(), costes, caché en Postgres, sincronización incremental de canales, RSS gratis, detección de Shorts, comentarios y seguimiento de vídeos. Úsala antes de añadir o cambiar cualquier funcionalidad que lea datos de YouTube.
---

# Datos de YouTube y cuota

La cuota es de **10.000 unidades al día** (se reinicia a medianoche, hora del Pacífico). Cada llamada pasa por `yt()` en `src/server/youtube.ts`, que suma el coste en la tabla `quota` y cachea según el `ttl`.

## Costes

| Llamada | Coste | Notas |
|---|---|---|
| `search.list` (`searchVideoIds`, `searchChannelIds`, resolver un nombre) | **100** por página de 50 | La más cara: evítala en bucles |
| `channels.list` (`getChannels`) | 1 por cada 50 canales | |
| `videos.list` (`getVideos`, `getVideoFull`) | 1 por cada 50 vídeos | |
| `playlistItems.list` (`getUploadIds`) | 1 por página de 50 | Lista de subidas de un canal |
| `commentThreads.list` (`getComments`) | 1 por página (≤100) | Cacheado 6 h |
| RSS `feeds/videos.xml` (`rssLatest`) | **0** | Últimos 15 vídeos con título y fecha |
| `youtube.com/shorts/{id}` (detección de Shorts) | **0** | 200 = Short, 303 = vídeo normal |
| `suggestqueries.google.com` (`suggest`) | **0** | Autocompletado |

## Reglas

1. **Busca primero en Postgres.** Canales: `getChannelRow`/`channelVideos` (`repo.ts`). Búsquedas de nicho: `findNicheSearch` (24 h). Solo llama a la API si falta el dato o está caducado.
2. **Guarda todo lo que pidas**: `upsertChannels()` y `upsertVideos()`. `upsertVideos` además detecta cambios de título, descripción y tags y guarda el histórico de vistas.
3. **Canales**: usa `channelAnalysis(input, { limit, force, view })` (`services.ts`). Por debajo, `syncChannel()`:
   - primera vez: canal + 200 vídeos (≈9 unidades) y el resto del historial en segundo plano (`startBackfill`);
   - después: como mucho cada 20 min, vídeos nuevos por RSS y vistas de los recientes.
4. **`ttl` en `yt()`**: `0` para canales y vídeos (van a sus tablas); horas o días para búsquedas y handles (van a `api_cache`). Las fechas en los parámetros deben estar redondeadas al día para que la caché funcione.
5. **Shorts**: no los marca la API. `markShorts()` usa la duración (≤60 s = Short), comprueba la URL `/shorts/` entre 61 y 180 s y reutiliza lo que ya está en la base de datos.
6. **Vídeos en seguimiento** (`tracked_videos`): cada ficha abierta entra en seguimiento. El vigilante (`ensureMonitor` en `sync.ts`) refresca cada 3 h sus vistas y compara la miniatura por hash.
7. **Errores**: `YTError` con `reason` (`quotaExceeded`, `keyInvalid`, `commentsDisabled`…). Muestra mensajes en español; no reintentes en bucle si la cuota se agotó.

## Antes de dar por buena una funcionalidad

- Calcula su coste en el peor caso y muéstralo en la interfaz si pasa de unas pocas unidades (ver «Coste ≈ … unidades» en el Niche Finder y en «Panel desde una idea»).
- Prueba que la segunda ejecución sale de la base de datos o de la caché (0 unidades).
