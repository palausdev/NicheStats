import type { APIRoute } from 'astro';
import { deleteBoard } from '@/server/repo';
import { body, fail, getBoard, json, updateBoard } from '@/server/services';

export const GET: APIRoute = async ({ params }) => {
  try {
    return json(await getBoard(params.id!));
  } catch (e) {
    return fail(e);
  }
};

export const PUT: APIRoute = async ({ params, request }) => {
  try {
    const b = await body(request);
    const allowed: any = {};
    for (const k of ['name', 'description', 'targetChannelId', 'nodes', 'edges', 'viewport', 'projectId']) if (k in b) allowed[k] = b[k];
    return json(await updateBoard(params.id!, allowed));
  } catch (e) {
    return fail(e);
  }
};

export const DELETE: APIRoute = async ({ params }) => {
  try {
    await deleteBoard(params.id!);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
};
