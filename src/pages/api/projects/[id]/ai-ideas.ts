import type { APIRoute } from 'astro';
import { generateProjectIdeas } from '@/server/projects';
import { body, fail, json } from '@/server/services';

export const POST: APIRoute = async ({ params, request }) => {
  try {
    const b = await body<{ count?: number; extra?: string }>(request);
    return json(await generateProjectIdeas(params.id!, b));
  } catch (e) {
    return fail(e);
  }
};
