import type { APIRoute } from 'astro';
import { deleteNicheSearch, setNicheSaved } from '@/server/repo';
import { body, fail, json } from '@/server/services';

export const PATCH: APIRoute = async ({ params, request }) => {
  try {
    const b = await body<{ saved: boolean }>(request);
    await setNicheSaved(params.id!, !!b.saved);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
};

export const DELETE: APIRoute = async ({ params }) => {
  try {
    await deleteNicheSearch(params.id!);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
};
