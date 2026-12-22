import type { APIRoute } from 'astro';
import { fail, json, refreshBoard } from '@/server/services';

export const POST: APIRoute = async ({ params }) => {
  try {
    return json(await refreshBoard(params.id!));
  } catch (e) {
    return fail(e);
  }
};
