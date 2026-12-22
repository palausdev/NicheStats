import type { APIRoute } from 'astro';
import { addItems } from '@/server/projects';
import { body, fail, json } from '@/server/services';

// POST {items: [...]} o una sola tarjeta
export const POST: APIRoute = async ({ params, request }) => {
  try {
    const b = await body<any>(request);
    return json(await addItems(params.id!, Array.isArray(b.items) ? b.items : [b]));
  } catch (e) {
    return fail(e);
  }
};
