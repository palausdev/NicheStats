---
name: run-app
description: Arrancar, parar, revisar y probar NicheStats en local (servidor Astro en segundo plano, comprobaciones de la API con curl, cuota y logs). Úsala cuando haya que ejecutar la app, ver si funciona un cambio, mirar errores del servidor o reiniciarlo tras cambiar el esquema o el .env.
---

# Ejecutar y probar NicheStats

> Para **levantar** la app usa primero la skill `levantar-app` (`.claude/skills/levantar-app/levantar.sh` o `make up`). Esta skill cubre cómo probarla a fondo.

## Arrancar y parar

```bash
make dev-bg      # astro dev --background en http://localhost:4321
make status
make logs        # busca "[db]", "[monitor]", "[sync]", "[idea]" y errores 500
make stop
```

- Reinicia (`make stop && make dev-bg`) tras: cambiar `.env`, generar una migración o tocar `astro.config.mjs`.
- Si el servidor se arranca desde una sesión de Claude Code, elimina `ANTHROPIC_BASE_URL` del entorno: `env -u ANTHROPIC_BASE_URL npx astro dev --background`. `claude.ts` ya limpia esas variables para el CLI, pero así evitas sorpresas.
- Node puede estar en `~/.local/node/bin` (el Makefile lo añade al PATH).

## Comprobar que todo responde

```bash
curl -s localhost:4321/api/status | python3 -m json.tool | head -40   # clave, Claude, cuota, base de datos
curl -s "localhost:4321/api/channel?q=@veritasium" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['sync'])"
curl -s -X POST localhost:4321/api/niche -H 'content-type: application/json' -d '{"q":"historia militar","format":"long","publishedWithin":90,"order":"viewCount","pages":1,"language":"es"}' | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('error') or (d['fromCache'], d['quotaUsed'], d['metrics']['score']))"
curl -s localhost:4321/api/video/<videoId> | python3 -m json.tool | head
```

- Una búsqueda de nicho repetida en 24 h debe salir con `fromCache: true` y 0 unidades.
- Un canal ya visitado debe salir con `sync.fromDb: true`.
- Vigila la cuota: `/api/status` → `quota.used`. No gastes más de lo necesario al probar; reutiliza consultas ya cacheadas.

## Probar la interfaz

- Usa el navegador integrado contra `http://localhost:4321`. Con el panel estrecho, emula 1440×900 y vuelve a «desktop» al terminar.
- El arrastrar y soltar del Kanban y de la Semana usa la API nativa de HTML5: el ratón simulado no lo dispara. Lánzalo desde JS:
  ```js
  const dt = new DataTransfer();
  card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
  column.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  column.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  ```
- Las funciones de IA necesitan Claude Code con la sesión iniciada (`make claude-login`).

## Errores típicos

| Síntoma | Causa |
|---|---|
| `location is not defined` en una página | Se usó `window`/`location` durante el SSR de una isla |
| Fotos de perfil rotas | Falta `ChannelAvatar` o la política `no-referrer` |
| `Failed query: insert into …` | Texto con medio emoji hacia jsonb: falta `deepWellFormed()` |
| Panel lateral estrecho | Clases de ancho sin el prefijo `data-[side=right]:` |
| Cambios del esquema no aplicados | Falta `make db-generate` o reiniciar el servidor |
