import type { APIRoute } from 'astro';
import { listNicheSearches } from '@/server/repo';
import { fail, json } from '@/server/services';

// GET /api/niches[?saved=1] → historial de búsquedas (o solo las guardadas)
export const GET: APIRoute = async ({ url }) => {
  try {
    return json(await listNicheSearches({ saved: url.searchParams.get('saved') === '1', limit: 60 }));
  } catch (e) {
    return fail(e);
  }
};
