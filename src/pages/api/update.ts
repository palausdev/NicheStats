import type { APIRoute } from 'astro';
import { checkUpdate } from '@/server/setup';
import { fail, json } from '@/server/services';

// GET /api/update[?force=1] → versión instalada y última publicada (solo en la app de escritorio)
export const GET: APIRoute = async ({ url }) => {
  try {
    return json(await checkUpdate(url.searchParams.get('force') === '1'));
  } catch (e) {
    return fail(e);
  }
};
