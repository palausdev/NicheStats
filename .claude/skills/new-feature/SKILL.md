---
name: new-feature
description: Receta para añadir una funcionalidad completa a NicheStats (tipos, lógica de servidor, ruta de API, componente React con shadcn, página Astro y navegación) siguiendo las convenciones del proyecto. Úsala al construir una pantalla o función nueva de principio a fin.
---

# Añadir una funcionalidad

1. **Tipos** compartidos en `src/lib/types.ts` (lo que viaja entre servidor y cliente).
2. **Datos**: si hay que guardar algo, sigue la skill `db-change`. Si hay que leer YouTube, sigue `youtube-data` (coste, caché y que la segunda vez salga de Postgres).
3. **Lógica** en `src/server/<dominio>.ts`. Funciones puras de cálculo en `analysis.ts`; la orquestación en `services.ts` o en el módulo del dominio.
4. **API** en `src/pages/api/**.ts`:
   ```ts
   import type { APIRoute } from 'astro';
   import { body, fail, json } from '@/server/services';
   export const POST: APIRoute = async ({ params, request }) => {
     try { return json(await hacerAlgo(params.id!, await body(request))); } catch (e) { return fail(e); }
   };
   ```
5. **Interfaz** en `src/components/<área>/`:
   - pide datos con `api()` de `src/lib/api.ts` (muestra los errores en un toast; `{ silent: true }` para no hacerlo);
   - usa `PageHeader`, `Stat`, `VideoCard`, `ChannelAvatar`, `ScoreBadge`, `Empty`, `Loading`, `Markdown` de `components/app/shared.tsx`;
   - miniaturas → `openVideo(id)`; fotos de canal → `ChannelAvatar`; números → `num()`/`mult()`/`pct()`;
   - nada de `window`/`location` fuera de `useEffect` (SSR).
6. **Página** `src/pages/<ruta>.astro` con `<Layout title="…"><MiComponente client:load /></Layout>` y, si toca, una entrada en `NAV` de `components/app/Sidebar.tsx`.
7. **Si gasta cuota o tarda**, dilo en la interfaz (coste aproximado, progreso, «0 si la repites en 24 h»).
8. **Verifica**: `make check` (0 errors) → `make dev-bg` → prueba con curl y en el navegador (skill `run-app`). Actualiza el README si cambia lo que el usuario puede hacer.

Todo el texto visible va en español, claro y sin tecnicismos innecesarios: el público son creadores que empiezan con canales faceless.
