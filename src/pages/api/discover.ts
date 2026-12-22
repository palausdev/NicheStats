import type { APIRoute } from 'astro';
import { feedCategories, feedJob, feedLangsToday, getFeed, latestFeed, startFeed } from '@/server/discover';
import { getSetting, setSetting } from '@/server/store';
import { body, fail, json } from '@/server/services';
import { isLang } from '@/lib/languages';
import { YTError } from '@/server/youtube';

/** El idioma pedido o, si no se pide ninguno, el que se genera solo cada día. */
function pickLang(lang: string | null | undefined, autoLang: string) {
  if (!lang) return autoLang;
  if (!isLang(lang)) throw new YTError('Ese idioma no está disponible en los outliers del día.', 400);
  return lang;
}

// GET ?lang= → feed de hoy (o el último disponible) + estado de la generación
export const GET: APIRoute = async ({ url }) => {
  try {
    const autoLang = await getSetting<string>('feedLanguage', 'es');
    const lang = pickLang(url.searchParams.get('lang'), autoLang);
    const today = await getFeed(lang);
    return json({
      lang,
      autoLang,
      langsToday: await feedLangsToday(),
      today: !!today,
      feed: today ?? (await latestFeed(lang)),
      job: feedJob(lang) ?? null,
      categories: await feedCategories(),
      auto: await getSetting<boolean>('feedAuto', false),
    });
  } catch (e) {
    return fail(e);
  }
};

// POST {lang?, force?, categories?, auto?, autoLang?, start?} → genera (o regenera) el feed de hoy en `lang` y guarda preferencias.
// `autoLang` es el idioma que se genera solo cada día; pedir otro `lang` no lo cambia.
export const POST: APIRoute = async ({ request }) => {
  try {
    const b = await body<{ lang?: string; autoLang?: string; force?: boolean; categories?: string[]; auto?: boolean; start?: boolean }>(request);
    if (b.categories) await setSetting('feedCategories', b.categories);
    if (typeof b.auto === 'boolean') await setSetting('feedAuto', b.auto);
    if (b.autoLang) await setSetting('feedLanguage', pickLang(b.autoLang, 'es'));
    const lang = pickLang(b.lang, await getSetting<string>('feedLanguage', 'es'));
    const job = b.start === false ? feedJob(lang) ?? null : startFeed(lang, !!b.force);
    return json({ job });
  } catch (e) {
    return fail(e);
  }
};
