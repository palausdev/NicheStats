import type { APIRoute } from 'astro';
import { boardsOfProject, deleteProject, listItems, projectSummary, updateProject } from '@/server/projects';
import { body, fail, json } from '@/server/services';

export const GET: APIRoute = async ({ params }) => {
  try {
    const [project, items, boards] = await Promise.all([projectSummary(params.id!), listItems(params.id!), boardsOfProject(params.id!)]);
    return json({ project, items, boards });
  } catch (e) {
    return fail(e);
  }
};

export const PUT: APIRoute = async ({ params, request }) => {
  try {
    return json(await updateProject(params.id!, await body(request)));
  } catch (e) {
    return fail(e);
  }
};

export const DELETE: APIRoute = async ({ params }) => {
  try {
    await deleteProject(params.id!);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
};
