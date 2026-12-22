import type { APIRoute } from 'astro';
import { getComments } from '@/server/youtube';
import { commentsInsight } from '@/server/videoDetail';
import { fail, json } from '@/server/services';

// GET ?order=relevance|time → comentarios (1 unidad, cacheados 6 h)
export const GET: APIRoute = async ({ params, url }) => {
  try {
    const order = url.searchParams.get('order') === 'time' ? 'time' : 'relevance';
    return json(await getComments(params.id!, order, 50));
  } catch (e) {
    return fail(e);
  }
};

// POST → resumen de comentarios con Claude
export const POST: APIRoute = async ({ params }) => {
  try {
    return json(await commentsInsight(params.id!));
  } catch (e) {
    return fail(e);
  }
};
