import type { APIRoute } from 'astro';
import { boardAnalysis, fail, json } from '@/server/services';

export const POST: APIRoute = async ({ params }) => {
  try {
    return json(await boardAnalysis(params.id!));
  } catch (e) {
    return fail(e);
  }
};
