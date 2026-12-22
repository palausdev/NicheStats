import type { APIRoute } from 'astro';
import { addPublished, dismissPublished, linkPublished, publishedStatus } from '@/server/projects';
import { body, fail, json } from '@/server/services';

// Vídeos publicados en el canal del proyecto que encajan con una tarjeta (o que no tienen tarjeta)
export const GET: APIRoute = async ({ params }) => {
  try {
    return json(await publishedStatus(params.id!));
  } catch (e) {
    return fail(e);
  }
};

// POST {action: 'link', itemId, videoId} | {action: 'add', videoId} | {action: 'dismiss', videoId, itemId?}
export const POST: APIRoute = async ({ params, request }) => {
  try {
    const b = await body<{ action: string; itemId?: string; videoId: string }>(request);
    if (b.action === 'link' && b.itemId) return json(await linkPublished(b.itemId, b.videoId));
    if (b.action === 'add') return json(await addPublished(params.id!, b.videoId));
    if (b.action === 'dismiss') {
      await dismissPublished(params.id!, b.videoId, b.itemId);
      return json({ ok: true });
    }
    throw new Error('Acción no válida.');
  } catch (e) {
    return fail(e);
  }
};
