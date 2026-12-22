import type { APIRoute } from 'astro';
import { createProject, listProjects } from '@/server/projects';
import { body, fail, json } from '@/server/services';

export const GET: APIRoute = async () => {
  try {
    return json(await listProjects());
  } catch (e) {
    return fail(e);
  }
};

// POST {name?, channel? (URL/@handle/ID), niche?, color?, format?}
export const POST: APIRoute = async ({ request }) => {
  try {
    return json(await createProject(await body(request)));
  } catch (e) {
    return fail(e);
  }
};
