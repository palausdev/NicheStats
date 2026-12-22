// Idiomas del Niche Finder y detección aproximada del idioma de un título.

export type Lang = 'es' | 'en' | 'pt' | 'it' | 'fr' | 'de' | 'ja';

export const LANGUAGES: { code: Lang; label: string }[] = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'Inglés' },
  { code: 'pt', label: 'Portugués' },
  { code: 'it', label: 'Italiano' },
  { code: 'fr', label: 'Francés' },
  { code: 'de', label: 'Alemán' },
  { code: 'ja', label: 'Japonés' },
];

export const isLang = (x: unknown): x is Lang => LANGUAGES.some((l) => l.code === x);
export const langLabel = (code: string) => LANGUAGES.find((l) => l.code === code)?.label ?? code;

const words = (s: string) => new Set(s.split(/\s+/));

/** Palabras muy frecuentes de cada idioma con alfabeto latino. Las compartidas van en todos los que las usan. */
const COMMON: Record<Exclude<Lang, 'ja'>, Set<string>> = {
  es: words('el la los las un una de del al y o en con por para que qué se su sus no más como cómo cuando es son fue este esta esto pero porque sin sobre entre hasta desde muy ya lo le nos mi tu yo historia años año mundo hoy así quién dónde todo todos nunca'),
  en: words('the a an and or of to in on for with at by from is are was were this that these those it its you your my we they he she his her not no how what why when who which will can do does did about than into after before have has had'),
  pt: words('o a os as um uma de do da dos das e ou em no na nos nas com por para que se seu sua não mais como quando é são foi este esta isso esse essa mas porque sem sobre entre até muito já você vocês ele ela eu nós história anos ano mundo hoje pelo pela ao também quem onde tudo todos nunca'),
  it: words('il lo la i gli le un uno una di del della dello dei degli delle al alla ai e o in nel nella con per che si suo sua non più come quando è sono fu questo questa ma perché senza su tra fino molto già ci ho ha hanno storia anni anno mondo oggi così chi dove tutto tutti mai da dal dalla'),
  fr: words("le la les un une de du des au aux et ou en dans avec par pour que qui se son sa ses ne pas plus comme comment quand est sont fut ce cette ces mais pourquoi sans sur entre très déjà vous nous il elle je histoire ans année monde aujourd'hui où tout tous jamais"),
  de: words('der die das den dem des ein eine einen einem einer und oder in im mit von vom zu zum zur für auf aus bei nach über unter nicht kein keine mehr wie wann ist sind war waren wird werden dieser diese dieses aber warum ohne zwischen sehr schon sie er es ich wir ihr geschichte jahre jahr welt heute wer wo alle alles nie so sich'),
};

const FOREIGN_SCRIPT = /[\u0370-\u03FF\u0400-\u04FF\u0590-\u06FF\u0900-\u0DFF\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g;
const KANA = /[\u3040-\u30FF]/;

/**
 * ¿Es este vídeo del idioma pedido? `tag` es el idioma que declara YouTube (p. ej. «pt-BR»), si lo hay.
 * Sin etiqueta se decide por el título: alfabeto y palabras frecuentes. Ante la duda, se acepta.
 */
export function matchesLanguage(title: string, tag: string | undefined | null, lang: string): boolean {
  if (!lang) return true;
  const letters = title.match(/\p{L}/gu)?.length ?? 0;
  const foreign = title.match(FOREIGN_SCRIPT)?.length ?? 0;
  // Muchos canales dejan «en» puesto en vídeos con el título en hindi, árabe…
  if (lang !== 'ja' && foreign > letters / 2) return false;
  // El kana solo se usa en japonés, así que pesa más que una etiqueta mal puesta
  if (lang === 'ja' && KANA.test(title)) return true;
  const declared = tag?.toLowerCase().split('-')[0];
  if (declared && declared !== 'zxx' && declared !== 'und') return declared === lang;
  if (lang === 'ja') return false;
  if (foreign > 0) return false;
  if (!(lang in COMMON)) return true;
  const tokens = title.toLowerCase().match(/[\p{L}']+/gu) ?? [];
  const hits = (l: keyof typeof COMMON) => tokens.filter((t) => COMMON[l].has(t)).length;
  const own = hits(lang as keyof typeof COMMON);
  return (Object.keys(COMMON) as (keyof typeof COMMON)[]).every((l) => hits(l) <= own);
}
