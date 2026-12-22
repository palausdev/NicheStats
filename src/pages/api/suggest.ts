import type { APIRoute } from 'astro';
import { json } from '@/server/services';
import { suggest } from '@/server/youtube';

export const GET: APIRoute = async ({ url }) => json(await suggest(url.searchParams.get('q') ?? '', url.searchParams.get('hl') ?? 'es'));
