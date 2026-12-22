import type { APIRoute } from 'astro';
import fs from 'node:fs';
import { thumbFilePath } from '@/server/videoDetail';

// Descarga de la miniatura: ?size=maxres|hq (actual) o ?file=… (versión guardada en el historial)
export const GET: APIRoute = async ({ params, url }) => {
  const id = params.id!;
  if (!/^[\w-]{11}$/.test(id)) return new Response('id no válido', { status: 400 });
  const file = url.searchParams.get('file');
  const inline = url.searchParams.get('inline') === '1';
  const headers = (name: string) => ({
    'content-type': 'image/jpeg',
    'cache-control': 'public, max-age=86400',
    ...(inline ? {} : { 'content-disposition': `attachment; filename="${name}"` }),
  });
  if (file) {
    const p = thumbFilePath(id, file);
    if (!p) return new Response('No encontrada', { status: 404 });
    return new Response(fs.readFileSync(p), { headers: headers(`${id}-${file}`) });
  }
  const sizes = url.searchParams.get('size') === 'hq' ? ['hqdefault'] : ['maxresdefault', 'sddefault', 'hqdefault'];
  for (const s of sizes) {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${s}.jpg`);
    if (r.ok) return new Response(await r.arrayBuffer(), { headers: headers(`${id}-${s}.jpg`) });
  }
  return new Response('No encontrada', { status: 404 });
};
