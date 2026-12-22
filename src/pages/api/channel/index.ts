import type { APIRoute } from 'astro';
import { channelAnalysis, fail, json } from '@/server/services';

// GET /api/channel?q=…[&force=1]  → análisis desde la base de datos (sincroniza solo lo que falte)
export const GET: APIRoute = async ({ url }) => {
  try {
    const q = url.searchParams.get('q') ?? '';
    const force = url.searchParams.get('force') === '1';
    return json(await channelAnalysis(q, { force, view: true }));
  } catch (e) {
    return fail(e);
  }
};
