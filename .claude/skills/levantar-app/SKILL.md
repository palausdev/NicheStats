---
name: levantar-app
description: Levanta NicheStats en local y lo deja listo para probar — comprueba Node 22, dependencias y .env, arranca (o reutiliza) el servidor en segundo plano en http://localhost:4321, espera a que responda, resume el estado (YouTube, Claude, base de datos, cuota) y abre la app en el navegador. Úsala cuando el usuario pida arrancar, levantar, abrir, reiniciar o probar la app en local, o antes de verificar un cambio en el navegador.
---

# Levantar la app en local

Todo lo hace un script. Ejecútalo desde la raíz del proyecto:

```bash
.claude/skills/levantar-app/levantar.sh            # arranca o reutiliza el servidor
.claude/skills/levantar-app/levantar.sh --smoke    # y además prueba las páginas y rutas principales (0 unidades)
.claude/skills/levantar-app/levantar.sh --restart  # tras cambiar .env, el esquema (migraciones) o astro.config.mjs
.claude/skills/levantar-app/levantar.sh --stop     # para el servidor
```

`make up` es lo mismo que el script con `--smoke`.

## Qué hace

1. Comprueba que hay **Node 22+**. Añade `~/.local/node/bin` al PATH por si Node se instaló con `make node`.
2. Ejecuta `npm ci` si faltan `node_modules` o si `package-lock.json` es más nuevo que lo instalado.
3. Revisa `.env`: si no existe, lo crea desde `.env.example` y se detiene. Avisa si falta `YOUTUBE_API_KEY`.
4. Si `http://localhost:4321/api/status` ya responde, **reutiliza** el servidor. Si no, lo arranca con `astro dev --background`, sin `ANTHROPIC_BASE_URL` ni `ANTHROPIC_API_KEY` heredados, y espera hasta 60 s. El primer arranque aplica las migraciones pendientes.
5. Muestra un resumen sacado de `/api/status`: clave de YouTube, Claude, base de datos (canales y vídeos guardados), cuota del día y paneles.
6. Con `--smoke`, pide `/`, `/niche`, `/channel`, `/boards`, `/projects`, `/settings` y las rutas de lectura de la API. Ninguna gasta cuota de YouTube.

## Códigos de salida y qué hacer

| Código | Significa | Qué hacer |
|---|---|---|
| 0 | Listo | Abre la app (abajo) |
| 2 | Falta Node 22 | `make node` (instala Node en `~/.local/node` sin sudo; pide permiso al usuario antes de descargar) |
| 3 | Faltaba `.env` | Se ha creado: el usuario debe poner `YOUTUBE_API_KEY`. No escribas tú claves |
| 4 | El servidor no responde | El script muestra los últimos logs. Revisa errores de compilación o de migraciones y `make logs` |

## Después de levantarla

- **Para que el usuario la vea**: abre el navegador integrado en `http://localhost:4321` (`navigate` o `preview_start` con esa URL). La configuración `nichestats` de `.claude/launch.json` se conecta al servidor ya arrancado, sin lanzar otro.
- **Para probar una pantalla concreta**: `/niche`, `/channel?q=@canal`, `/boards`, `/boards/<id>`, `/projects`, `/settings`.
- Si el panel del navegador es estrecho, emula 1440×900 para probar y vuelve a «desktop» al terminar.
- Para pruebas más a fondo (API con curl, arrastrar y soltar, errores típicos), sigue la skill `run-app`.

## No hagas

- No lances un segundo servidor (`make dev`, `npm run dev`) si ya hay uno: PGlite (`data/pg`) solo admite un proceso.
- No reinicies si el usuario tiene trabajo en marcha (por ejemplo, un «Panel desde una idea» generándose): los trabajos en memoria se pierden.
- No gastes cuota para «comprobar que funciona». `--smoke` solo lee datos guardados.
