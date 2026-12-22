import type { APIRoute } from 'astro';
import { body, channelAI, fail, json } from '@/server/services';

export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<{ channelId: string }>(request);
    return json(await channelAI(b.channelId));
  } catch (e) {
    return fail(e);
  }
};
