import type { APIRoute } from 'astro';
import { homeSummary } from '@/server/home';
import { fail, json } from '@/server/services';

// GET /api/home?days=7|28|90 → resumen de tus canales (los vinculados a proyectos) en ese periodo
export const GET: APIRoute = async ({ url }) => {
  try {
    return json(await homeSummary(Number(url.searchParams.get('days') ?? 28)));
  } catch (e) {
    return fail(e);
  }
};
