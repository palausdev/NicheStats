import type { APIRoute } from 'astro';
import { startIdeaBoard, type IdeaRequest } from '@/server/ideaBoard';
import { body, fail, json } from '@/server/services';

// POST /api/boards/generate {idea, format, …} → arranca el trabajo y devuelve su id
export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<IdeaRequest>(request);
    if (!b.idea?.trim() || b.idea.trim().length < 8) return json({ error: 'Describe tu idea con algo más de detalle' }, 400);
    return json(startIdeaBoard({ ...b, idea: b.idea.trim(), format: b.format ?? 'long' }));
  } catch (e) {
    return fail(e);
  }
};
