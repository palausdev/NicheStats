import type { APIRoute } from 'astro';
import { body, discoverCompetitors, fail, json } from '@/server/services';

export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<{ channelId: string; exclude?: string[] }>(request);
    return json(await discoverCompetitors(b.channelId, b.exclude ?? []));
  } catch (e) {
    return fail(e);
  }
};
