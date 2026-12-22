import type { APIRoute } from 'astro';
import { importStylesFromBoards } from '@/server/projects';
import { fail, json } from '@/server/services';

// POST → importa las fórmulas de miniatura de los paneles del proyecto
export const POST: APIRoute = async ({ params }) => {
  try {
    return json(await importStylesFromBoards(params.id!));
  } catch (e) {
    return fail(e);
  }
};
