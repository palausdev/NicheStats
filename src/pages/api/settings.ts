import type { APIRoute } from 'astro';
import { cacheClear, setSetting } from '@/server/store';
import { body, fail, json } from '@/server/services';
import { isTheme } from '@/lib/theme';

export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<{ youtubeApiKey?: string; defaultRpm?: number; clearCache?: boolean; theme?: string }>(request);
    if (typeof b.youtubeApiKey === 'string') await setSetting('youtubeApiKey', b.youtubeApiKey.trim());
    if (typeof b.defaultRpm === 'number' && b.defaultRpm >= 0) await setSetting('defaultRpm', b.defaultRpm);
    if (b.theme !== undefined) {
      if (!isTheme(b.theme)) throw new Error('Apariencia no válida: elige oscuro, claro o sistema.');
      await setSetting('theme', b.theme);
    }
    const cleared = b.clearCache ? await cacheClear() : 0;
    return json({ ok: true, cleared });
  } catch (e) {
    return fail(e);
  }
};
