import type { APIRoute } from 'astro';
import { getJob } from '@/server/ideaBoard';
import { json } from '@/server/services';

export const GET: APIRoute = ({ params }) => {
  const job = getJob(params.id!);
  return job ? json(job) : json({ error: 'Trabajo no encontrado (¿se reinició el servidor?)' }, 404);
};
