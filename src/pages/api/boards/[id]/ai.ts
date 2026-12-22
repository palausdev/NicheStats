import type { APIRoute } from 'astro';
import { body, boardAI, fail, json } from '@/server/services';

export const POST: APIRoute = async ({ params, request }) => {
  try {
    const b = await body<{ extra?: string }>(request);
    return json(await boardAI(params.id!, b.extra));
  } catch (e) {
    return fail(e);
  }
};
