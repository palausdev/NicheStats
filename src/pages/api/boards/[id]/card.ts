import type { APIRoute } from 'astro';
import { body, cardFromAnalysis, channelAnalysis, fail, json } from '@/server/services';

// Devuelve los datos de tarjeta de un canal (para añadirlo al panel)
export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<{ input: string; role?: 'target' | 'competitor'; force?: boolean }>(request);
    const a = await channelAnalysis(b.input, { limit: 200, force: b.force });
    return json(cardFromAnalysis(a, b.role ?? 'competitor'));
  } catch (e) {
    return fail(e);
  }
};
