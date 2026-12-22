import type { APIRoute } from 'astro';
import { moveItems } from '@/server/projects';
import { body, fail, json } from '@/server/services';

// POST {moves: [{id, status?, position?, scheduledAt?}]}
export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<{ moves: any[] }>(request);
    await moveItems(b.moves ?? []);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
};
