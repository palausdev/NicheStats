import type { APIRoute } from 'astro';
import { videoDetail } from '@/server/videoDetail';
import { fail, json } from '@/server/services';

// Ficha completa del vídeo (1 unidad; la primera vez también sincroniza su canal)
export const GET: APIRoute = async ({ params }) => {
  try {
    return json(await videoDetail(params.id!));
  } catch (e) {
    return fail(e);
  }
};
