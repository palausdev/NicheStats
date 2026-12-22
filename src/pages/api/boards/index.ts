import type { APIRoute } from 'astro';
import { createBoard, listBoards } from '@/server/repo';
import { body, fail, json } from '@/server/services';

export const GET: APIRoute = async () => {
  try {
    return json(
      (await listBoards()).map(({ nodes, edges, analysis, ...b }) => ({ ...b, channels: nodes.filter((n) => n.type === 'channel').length, notes: nodes.filter((n) => n.type === 'note').length })),
    );
  } catch (e) {
    return fail(e);
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<{ name?: string; description?: string; projectId?: string }>(request);
    return json(await createBoard(b.name?.trim() || 'Nuevo panel', b.description, b.projectId));
  } catch (e) {
    return fail(e);
  }
};
