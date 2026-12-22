import type { APIRoute } from 'astro';
import { deleteItem, updateItem } from '@/server/projects';
import { body, fail, json } from '@/server/services';

export const PUT: APIRoute = async ({ params, request }) => {
  try {
    return json(await updateItem(params.id!, await body(request)));
  } catch (e) {
    return fail(e);
  }
};

export const DELETE: APIRoute = async ({ params }) => {
  try {
    await deleteItem(params.id!);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
};
