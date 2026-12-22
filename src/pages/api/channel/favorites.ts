import type { APIRoute } from 'astro';
import { setFavorite } from '@/server/repo';
import { body, fail, favoritesOverview, json } from '@/server/services';

// GET /api/channel/favorites → resumen de los favoritos con lo guardado (0 unidades)
export const GET: APIRoute = async () => {
  try {
    return json(await favoritesOverview());
  } catch (e) {
    return fail(e);
  }
};

// POST /api/channel/favorites { channelId, favorite } → marca o desmarca un canal como favorito
export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<{ channelId?: string; favorite?: boolean }>(request);
    if (!b.channelId) throw new Error('Falta el canal.');
    await setFavorite(b.channelId, !!b.favorite);
    return json({ ok: true, favorite: !!b.favorite });
  } catch (e) {
    return fail(e);
  }
};
