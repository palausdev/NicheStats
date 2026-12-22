import type { APIRoute } from 'astro';
import { latestNewVideos, trackedChannelIds } from '@/server/repo';
import { fail, json } from '@/server/services';

// Vídeos publicados en los últimos 7 días por los canales de tus paneles
export const GET: APIRoute = async ({ url }) => {
  try {
    const days = Math.min(30, +(url.searchParams.get('days') ?? 7));
    return json(await latestNewVideos(await trackedChannelIds(), days, 40));
  } catch (e) {
    return fail(e);
  }
};
