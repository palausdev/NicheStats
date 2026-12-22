// Categorías de nichos faceless: chips rápidos del Niche Finder y «Outliers del día».

import type { Lang } from './languages';

export interface NicheCategory {
  key: string;
  label: string;
  emoji: string;
  /** Búsqueda en cada idioma (chips rápidos y feed del día). */
  q: Record<Lang, string>;
  /** Incluida por defecto en «Outliers del día». */
  feed: boolean;
}

// En italiano y alemán, «historia» lleva el idioma en la búsqueda: sin él, YouTube devuelve casi todo en inglés
// (probado: de 1 a 24 vídeos italianos y de 11 a 20 alemanes). En otras categorías restringe demasiado.
export const NICHE_CATEGORIES: NicheCategory[] = [
  { key: 'historia', label: 'Historia', emoji: '🏛️', feed: true, q: { es: 'historia documental', en: 'history documentary', pt: 'história documentário', it: 'documentario storia italiano', fr: 'histoire documentaire', de: 'doku deutsch geschichte', ja: '歴史 解説' } },
  { key: 'motor', label: 'Motor', emoji: '🚗', feed: true, q: { es: 'historia de coches', en: 'car history documentary', pt: 'história dos carros', it: 'storia delle auto', fr: 'histoire automobile', de: 'auto geschichte doku', ja: '車 歴史 解説' } },
  { key: 'finanzas', label: 'Finanzas', emoji: '💰', feed: true, q: { es: 'finanzas personales dinero', en: 'personal finance money', pt: 'finanças pessoais dinheiro', it: 'finanza personale soldi', fr: 'finances personnelles argent', de: 'finanzen geld investieren', ja: 'お金 投資 解説' } },
  { key: 'truecrime', label: 'True crime', emoji: '🔪', feed: true, q: { es: 'true crime caso real', en: 'true crime case documentary', pt: 'true crime caso real', it: 'true crime italia caso', fr: 'affaire criminelle documentaire', de: 'true crime deutsch', ja: '事件 解説' } },
  { key: 'naturaleza', label: 'Naturaleza', emoji: '🌿', feed: true, q: { es: 'documental naturaleza animales', en: 'nature animals documentary', pt: 'documentário natureza animais', it: 'documentario natura animali', fr: 'documentaire nature animaux', de: 'natur tiere doku', ja: '動物 自然 ドキュメンタリー' } },
  { key: 'misterio', label: 'Misterio', emoji: '🕵️', feed: false, q: { es: 'misterios sin resolver', en: 'unsolved mysteries', pt: 'mistérios sem solução', it: 'misteri irrisolti', fr: 'mystères non résolus', de: 'ungelöste rätsel mysterien', ja: '未解決 ミステリー' } },
  { key: 'ciencia', label: 'Ciencia', emoji: '🔬', feed: false, q: { es: 'curiosidades de ciencia', en: 'science explained', pt: 'curiosidades da ciência', it: 'curiosità scientifiche', fr: 'science expliquée', de: 'wissenschaft erklärt', ja: '科学 解説' } },
  { key: 'tecnologia', label: 'Tecnología', emoji: '💻', feed: false, q: { es: 'tecnología explicada', en: 'technology explained', pt: 'tecnologia explicada', it: 'tecnologia spiegata', fr: 'technologie expliquée', de: 'technologie erklärt', ja: 'テクノロジー 解説' } },
];

export const categoryQuery = (c: NicheCategory, lang: string) => c.q[lang as Lang] ?? c.q.es;

export type ChannelKind = 'faceless' | 'presentador' | 'medio' | 'otro';

export const KIND_LABEL: Record<ChannelKind, string> = {
  faceless: 'Faceless',
  presentador: 'Con presentador',
  medio: 'Medio / cadena',
  otro: 'Otro',
};
