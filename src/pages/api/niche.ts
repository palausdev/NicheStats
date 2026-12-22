import type { APIRoute } from 'astro';
import type { NicheSearchParams } from '@/lib/types';
import { getNicheSearch } from '@/server/repo';
import { body, fail, json, nicheSearch } from '@/server/services';

// POST /api/niche {…params, refresh?} → búsqueda (o la guardada de las últimas 24 h)
export const POST: APIRoute = async ({ request }) => {
  try {
    const { refresh, ...p } = await body<NicheSearchParams & { refresh?: boolean }>(request);
    if (!p.q?.trim()) return json({ error: 'Escribe una palabra clave o nicho' }, 400);
    const defaults: NicheSearchParams = { q: '', publishedWithin: 90, format: 'long', order: 'viewCount', pages: 1, language: '', region: '' };
    const params: NicheSearchParams = { ...defaults, ...p, q: p.q.trim() };
    return json(await nicheSearch(params, { refresh }));
  } catch (e) {
    return fail(e);
  }
};

// GET /api/niche?id=… → una búsqueda guardada, sin gastar cuota
export const GET: APIRoute = async ({ url }) => {
  try {
    const r = await getNicheSearch(url.searchParams.get('id') ?? '');
    if (!r || !(r.result as any)?.videos) return json({ error: 'Búsqueda no encontrada' }, 404);
    return json({ ...(r.result as object), id: r.id, saved: r.saved, fromCache: true, quotaUsed: 0 });
  } catch (e) {
    return fail(e);
  }
};
