// Lógica de análisis: outliers, métricas de canal, scoring de nichos y análisis de competencia.
import { num } from '@/lib/format';
import type {
  BucketStat,
  Channel,
  ChannelAnalysis,
  CompetitionAnalysis,
  CompetitorRow,
  FormatStats,
  KeywordStat,
  NicheChannel,
  NicheMetrics,
  NicheVideo,
  Opportunity,
  ScoredVideo,
  TitleStats,
  Video,
  ChannelSnapshot,
  SyncInfo,
} from '@/lib/types';

const DAY = 86400_000;
const TZ = 'Europe/Madrid';

export const median = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const daysAgo = (iso: string) => Math.max(0, (Date.now() - new Date(iso).getTime()) / DAY);

// ---------- Texto
const STOP = new Set(
  `a al algo algunas algunos ante antes como con contra cual cuando de del desde donde dos el ella ellas ellos en entre era es esa esas ese eso esos esta estas este esto estos fue fueron ha han hasta hay la las le les lo los mas más me mi mis muy ni no nos o os otra otro para pero por porque que qué quien se sea ser si sí sin sobre son su sus te tu tus un una uno unos y ya yo así cómo esto ese todo toda todos todas nuevo nueva vez veces hacer hace hecho tiene tienen tener puede pueden aqui aquí ahora solo sólo cada tan tanto mejor peor gran grande
  the a an and or of to in on for with at by from is are was were be been it its this that these those as you your i my me we our they their he she his her them not no yes do does did how what why when where who which will can just get got vs over into out up about than then so if all any more most new best top part ep episode official video full hd 4k shorts short
  through hard fps ep. vol well good bad better worse great huge tiny small almost also only next back again away another other same different using used use found find finally
  something anything everything nothing happens happened happen really actually every thing things people world ever never make made makes like one two three first last way time times years year day days know need want see look going gonna let lets here there real really still even much many little big why's what's it's don't can't won't i'm you're inside without because could would should might must try tried trying watch watching tested test explained explain truth secret secrets
  cosas cosa gente mundo nunca siempre años año día días hizo hacen hacer haces ver mira mirar porqué verdad secreto secretos realmente explicado explicación quiero tienes nadie alguien sabías sabes debes nunca
  os das dos uma com não são foi você vocês isso esse essa pelo pela também muito mais anos mundo sem até
  il gli dei degli delle della dello nel nella che per più sono questo questa perché anni mondo tutto tutti dal dalla alla
  les des une du dans avec pour qui pas plus est sont cette ces mais pourquoi très vous nous ans monde tout tous
  der das den dem ein eine einen einem einer und von vom zum zur für auf aus bei nach über nicht kein keine mehr wie ist sind wird werden dieser diese dieses aber warum ohne sehr sie ich wir jahre jahr welt alle alles`.split(/\s+/),
);

// El japonés no separa palabras con espacios: las saca Intl.Segmenter. Fuera las partículas (solo hiragana)
const japanese = new Intl.Segmenter('ja', { granularity: 'word' });
const isJapanese = (s: string) => /[\u3040-\u30FF]/.test(s);

export function tokenize(title: string): string[] {
  if (isJapanese(title))
    return [...japanese.segment(title.toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[#@][\p{L}\d_]+/gu, ' '))]
      .filter((x) => x.isWordLike)
      .map((x) => x.segment)
      .filter((t) => t.length > 1 && !STOP.has(t) && !/^[\u3040-\u309F\d]+$/.test(t));
  return title
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#@][\p{L}\d_]+/gu, ' ')
    .replace(/[^\p{L}\d\s']/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP.has(t) && !/^\d+$/.test(t));
}

function terms(title: string): string[] {
  const t = tokenize(title);
  const bi: string[] = [];
  for (let i = 0; i < t.length - 1; i++) bi.push(t[i] + ' ' + t[i + 1]);
  return [...new Set([...t, ...bi])];
}

export function keywordStats(videos: { title: string; views: number; score?: number }[], minCount = 2, limit = 40): KeywordStat[] {
  const map = new Map<string, { views: number[]; scores: number[] }>();
  for (const v of videos) {
    for (const term of terms(v.title)) {
      const e = map.get(term) ?? { views: [], scores: [] };
      e.views.push(v.views);
      e.scores.push(v.score ?? 1);
      map.set(term, e);
    }
  }
  const out: KeywordStat[] = [];
  for (const [term, e] of map) {
    if (e.views.length < minCount) continue;
    out.push({
      term,
      count: e.views.length,
      medianScore: median(e.scores),
      totalViews: e.views.reduce((a, b) => a + b, 0),
      medianViews: median(e.views),
    });
  }
  // Quita unigramas redundantes cuando el bigrama tiene el mismo conteo
  const bigrams = out.filter((k) => k.term.includes(' '));
  const filtered = out.filter((k) => k.term.includes(' ') || !bigrams.some((b) => b.count === k.count && b.term.split(' ').includes(k.term)));
  return filtered.sort((a, b) => b.medianScore * Math.log2(b.count + 1) - a.medianScore * Math.log2(a.count + 1)).slice(0, limit);
}

const EMOJI = /\p{Extended_Pictographic}/u;
export function titleStats(vs: { title: string }[]): TitleStats {
  const n = vs.length || 1;
  const pct = (f: (t: string) => boolean) => Math.round((vs.filter((v) => f(v.title)).length / n) * 100);
  return {
    avgLength: Math.round(avg(vs.map((v) => v.title.length))),
    withNumber: pct((t) => /\d/.test(t)),
    withQuestion: pct((t) => /\?/.test(t)),
    withCaps: pct((t) => /\b[A-ZÁÉÍÓÚÑ]{4,}\b/.test(t)),
    withEmoji: pct((t) => EMOJI.test(t)),
    withBrackets: pct((t) => /[\[\(\|]/.test(t)),
  };
}

// ---------- Outliers
/** Puntuación outlier = vistas / mediana de los ~14 vídeos vecinos del mismo formato. */
export function scoreVideos(videos: Video[]): ScoredVideo[] {
  const out: ScoredVideo[] = [];
  for (const isShort of [false, true]) {
    const list = videos.filter((v) => v.isShort === isShort).sort((a, b) => +new Date(a.publishedAt) - +new Date(b.publishedAt));
    const global = median(list.map((v) => v.views)) || 1;
    list.forEach((v, i) => {
      const neigh = list.slice(Math.max(0, i - 7), i).concat(list.slice(i + 1, i + 8)).map((x) => x.views);
      const baseline = neigh.length >= 4 ? median(neigh) || global : global;
      const ageDays = daysAgo(v.publishedAt);
      out.push({
        ...v,
        baseline,
        score: baseline > 0 ? v.views / baseline : 0,
        ageDays,
        viewsPerDay: v.views / Math.max(1, ageDays),
        engagement: v.views ? (v.likes + v.comments) / v.views : 0,
      });
    });
  }
  return out.sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt));
}

function formatStats(vs: ScoredVideo[]): FormatStats {
  const recent = vs.filter((v) => v.ageDays <= 90);
  const outliers = vs.filter((v) => v.score >= 2);
  return {
    count: vs.length,
    medianViews: median(vs.map((v) => v.views)),
    avgViews: avg(vs.map((v) => v.views)),
    outliers: outliers.length,
    outlierRate: vs.length ? outliers.length / vs.length : 0,
    uploadsPerWeek: recent.length / (90 / 7),
    medianEngagement: median(vs.map((v) => v.engagement)),
    avgDuration: avg(vs.map((v) => v.duration)),
  };
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
function partsInTz(iso: string) {
  const d = new Date(iso);
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(d);
  const h = +new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(d);
  const idx = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(wd);
  return { wd: idx, h };
}

function bucket<T extends ScoredVideo>(vs: T[], labels: string[], key: (v: T) => number): BucketStat[] {
  return labels.map((label, i) => {
    const g = vs.filter((v) => key(v) === i);
    return { label, count: g.length, medianViews: median(g.map((v) => v.views)), medianScore: median(g.map((v) => v.score)) };
  });
}

export const DURATION_LABELS = ['<1 min', '1-4 min', '4-8 min', '8-15 min', '15-30 min', '30-60 min', '+60 min'];
export function durationBucket(sec: number) {
  const m = sec / 60;
  return m < 1 ? 0 : m < 4 ? 1 : m < 8 ? 2 : m < 15 ? 3 : m < 30 ? 4 : m < 60 ? 5 : 6;
}

export function analyzeChannel(channel: Channel, videos: Video[], ref?: ChannelSnapshot, sync?: SyncInfo): ChannelAnalysis {
  const scored = scoreVideos(videos);
  const long = scored.filter((v) => !v.isShort);
  const shorts = scored.filter((v) => v.isShort);
  const ageDays = daysAgo(channel.publishedAt);

  const last30 = scored.filter((v) => v.ageDays <= 30);
  const last90 = scored.filter((v) => v.ageDays <= 90);
  const sortedDates = scored.map((v) => +new Date(v.publishedAt)).sort((a, b) => b - a);
  const gaps = sortedDates.slice(0, 30).map((d, i, a) => (i ? (a[i - 1] - d) / DAY : NaN)).filter((x) => !isNaN(x));

  // Crecimiento real si tenemos snapshots anteriores
  const growth = ref
    ? { days: (Date.now() - +new Date(ref.at)) / DAY, subs: channel.subscribers - ref.subscribers, views: channel.views - ref.views }
    : null;
  const viewsLast90 = last90.reduce((a, v) => a + v.views, 0);
  const estMonthlyViews = growth && growth.days >= 3 ? (growth.views / growth.days) * 30 : viewsLast90 / 3;

  const forBuckets = long.length >= 10 ? long : scored;

  return {
    channel,
    sync: sync ?? { loaded: videos.length, total: channel.videoCount, backfilling: false, backfillDone: true, newVideos: 0, fromDb: false, quotaUsed: 0 },
    fetchedAt: new Date().toISOString(),
    sampleSize: scored.length,
    videos: scored,
    long: formatStats(long),
    shorts: formatStats(shorts),
    kpis: {
      ageDays,
      viewsPerSub: channel.subscribers ? channel.views / channel.subscribers : 0,
      avgViewsPerVideo: channel.videoCount ? channel.views / channel.videoCount : 0,
      recentMedianViews: median(long.slice(0, 30).map((v) => v.views)),
      viewsLast30: last30.reduce((a, v) => a + v.views, 0),
      viewsLast90,
      estMonthlyViews,
      lastUploadDaysAgo: scored.length ? Math.min(...scored.map((v) => v.ageDays)) : null,
      medianGapDays: gaps.length ? median(gaps) : null,
      growth,
    },
    outliers: scored.filter((v) => v.score >= 2 && v.ageDays >= 2).sort((a, b) => b.score - a.score),
    keywords: keywordStats(scored, 2, 40),
    tags: topTags(scored),
    byWeekday: bucket(forBuckets, WEEKDAYS, (v) => partsInTz(v.publishedAt).wd),
    byHour: bucket(forBuckets, Array.from({ length: 24 }, (_, i) => `${i}h`), (v) => partsInTz(v.publishedAt).h),
    byDuration: bucket(scored, DURATION_LABELS, (v) => durationBucket(v.duration)),
    titles: { all: titleStats(scored), outliers: titleStats(scored.filter((v) => v.score >= 2)) },
  };
}

function topTags(vs: Video[]) {
  const m = new Map<string, number>();
  for (const v of vs) for (const t of v.tags) m.set(t.toLowerCase(), (m.get(t.toLowerCase()) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([tag, count]) => ({ tag, count }));
}

// ---------- Niche finder
export function analyzeNiche(videos: Video[], channels: Channel[]): { videos: NicheVideo[]; channels: NicheChannel[]; metrics: NicheMetrics; keywords: KeywordStat[] } {
  const cmap = new Map(channels.map((c) => [c.id, c]));
  const nv: NicheVideo[] = videos
    .filter((v) => cmap.has(v.channelId))
    .map((v) => {
      const c = cmap.get(v.channelId)!;
      const ageDays = daysAgo(v.publishedAt);
      return {
        ...v,
        channelSubs: c.subscribers,
        channelCreated: c.publishedAt,
        channelVideoCount: c.videoCount,
        ratio: c.subscribers > 0 ? v.views / c.subscribers : v.views > 0 ? 99 : 0,
        ageDays,
        viewsPerDay: v.views / Math.max(1, ageDays),
      };
    });

  const chAgg = new Map<string, NicheChannel>();
  for (const v of nv) {
    const c = cmap.get(v.channelId)!;
    const e =
      chAgg.get(c.id) ??
      ({
        id: c.id,
        title: c.title,
        thumbnail: c.thumbnail,
        subscribers: c.subscribers,
        views: c.views,
        videoCount: c.videoCount,
        publishedAt: c.publishedAt,
        ageDays: daysAgo(c.publishedAt),
        appearances: 0,
        resultViews: 0,
        bestRatio: 0,
        avgViewsPerVideo: c.videoCount ? c.views / c.videoCount : 0,
      } as NicheChannel);
    e.appearances++;
    e.resultViews += v.views;
    e.bestRatio = Math.max(e.bestRatio, v.ratio);
    chAgg.set(c.id, e);
  }
  const nchannels = [...chAgg.values()].sort((a, b) => b.resultViews - a.resultViews);

  const n = nv.length || 1;
  const medianViews = median(nv.map((v) => v.views));
  const medianSubs = median(nchannels.map((c) => c.subscribers));
  const big = nv.filter((v) => v.channelSubs >= 1_000_000).length / n;
  const smallHits = nv.filter((v) => v.channelSubs < 100_000 && v.views > Math.max(v.channelSubs, 10_000));
  const newHits = nchannels.filter((c) => c.ageDays < 365 && c.bestRatio >= 1 && c.resultViews >= 10_000);
  const shortsShare = nv.filter((v) => v.isShort).length / n;

  const demand = clamp(((Math.log10(Math.max(1, medianViews)) - 3) / 3) * 100);
  const competition = clamp(big * 100 * 0.6 + clamp(((Math.log10(Math.max(1, medianSubs)) - 4) / 3) * 100) * 0.4);
  const opportunity = clamp((smallHits.length / n) * 100 * 2);
  const freshness = clamp(newHits.length * 20);
  const score = Math.round(0.35 * demand + 0.3 * opportunity + 0.15 * freshness + 0.2 * (100 - competition));

  const verdict =
    score >= 70 ? 'Muy buena oportunidad' : score >= 55 ? 'Buena oportunidad' : score >= 40 ? 'Oportunidad media' : 'Difícil / saturado';

  const insights: string[] = [];
  const fmt = num;
  insights.push(`Mediana de ${fmt(medianViews)} vistas por vídeo en los resultados.`);
  if (smallHits.length) insights.push(`${smallHits.length} vídeos de canales con <100K subs superan sus propios suscriptores: el algoritmo empuja este tema a canales pequeños.`);
  else insights.push('Casi ningún canal pequeño consigue tracción: los resultados los dominan canales grandes.');
  if (newHits.length) insights.push(`${newHits.length} canal(es) creados hace menos de un año ya tienen vídeos con tracción (${newHits.slice(0, 3).map((c) => c.title).join(', ')}).`);
  if (big > 0.4) insights.push(`El ${Math.round(big * 100)}% de los resultados son de canales de +1M subs: alta competencia.`);
  const distinct = nchannels.length;
  if (distinct / n < 0.4) insights.push(`Solo ${distinct} canales distintos en ${n} vídeos: pocos jugadores concentran el nicho.`);
  if (shortsShare > 0.5) insights.push(`El ${Math.round(shortsShare * 100)}% del contenido son Shorts.`);

  return {
    videos: nv.sort((a, b) => b.ratio - a.ratio),
    channels: nchannels,
    keywords: keywordStats(
      nv.map((v) => ({ title: v.title, views: v.views, score: Math.min(v.ratio, 50) })),
      2,
      30,
    ),
    metrics: {
      score,
      demand: Math.round(demand),
      competition: Math.round(competition),
      opportunity: Math.round(opportunity),
      freshness: Math.round(freshness),
      medianViews,
      medianSubs,
      bigChannelShare: big,
      smallChannelHits: smallHits.length,
      newChannelHits: newHits.length,
      distinctChannels: distinct,
      avgDuration: avg(nv.map((v) => v.duration)),
      shortsShare,
      verdict,
      insights,
    },
  };
}

// ---------- Competencia
export function competitorRow(a: ChannelAnalysis, role: 'target' | 'competitor'): CompetitorRow {
  const all = a.videos;
  return {
    channelId: a.channel.id,
    title: a.channel.title,
    thumbnail: a.channel.thumbnail,
    role,
    subscribers: a.channel.subscribers,
    medianViews: a.long.count ? a.long.medianViews : a.shorts.medianViews,
    viewsPerSub: a.channel.subscribers ? (a.long.medianViews || a.shorts.medianViews) / a.channel.subscribers : 0,
    uploadsPerWeek: a.long.uploadsPerWeek + a.shorts.uploadsPerWeek,
    outlierRate: all.length ? all.filter((v) => v.score >= 2).length / all.length : 0,
    engagement: median(all.map((v) => v.engagement)),
    avgDurationMin: a.long.avgDuration / 60,
    shortsShare: all.length ? a.shorts.count / all.length : 0,
    viewsLast30: a.kpis.viewsLast30,
    lastUploadDaysAgo: a.kpis.lastUploadDaysAgo,
  };
}

export function analyzeCompetition(target: ChannelAnalysis | undefined, competitors: ChannelAnalysis[]): CompetitionAnalysis {
  const rows = competitors.map((c) => competitorRow(c, 'competitor'));
  const targetRow = target ? competitorRow(target, 'target') : undefined;
  const thumbs = new Map(competitors.map((c) => [c.channel.id, c.channel.thumbnail]));
  const compVideos = competitors.flatMap((c) => c.videos);
  const compLong = compVideos.filter((v) => !v.isShort);

  const topOutliers = compVideos
    .filter((v) => v.score >= 2 && v.ageDays >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 40)
    .map((v) => ({ ...v, channelThumb: thumbs.get(v.channelId) ?? '' }));

  // Oportunidades: términos que funcionan por encima de la media en la competencia
  const targetTitles = (target?.videos ?? []).map((v) => new Set(terms(v.title)));
  const termMap = new Map<string, ScoredVideo[]>();
  for (const v of compVideos) for (const t of terms(v.title)) termMap.set(t, [...(termMap.get(t) ?? []), v]);
  const opportunities: Opportunity[] = [];
  // Palabras de los nombres de canal (p. ej. «smarter» de SmarterEveryDay) no son temas
  const nameTokens = new Set([...competitors, ...(target ? [target] : [])].flatMap((c) => tokenize(c.channel.title + ' ' + (c.channel.handle ?? '').replace('@', ''))));
  for (const [term, vs] of termMap) {
    if (term.split(' ').some((t) => nameTokens.has(t))) continue;
    const chans = new Set(vs.map((v) => v.channelId));
    if (vs.length < 2) continue;
    if (competitors.length > 2 && chans.size < 2 && vs.length < 4) continue;
    const ms = median(vs.map((v) => v.score));
    if (ms < 1.3) continue;
    const covered = targetTitles.filter((s) => s.has(term)).length;
    opportunities.push({
      term,
      competitorVideos: vs.length,
      medianScore: ms,
      medianViews: median(vs.map((v) => v.views)),
      coveredByTarget: covered,
      examples: [...vs]
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((v) => ({ id: v.id, title: v.title, channelTitle: v.channelTitle, views: v.views, score: v.score, thumbnail: v.thumbnail })),
    });
  }
  opportunities.sort((a, b) => b.medianScore * Math.log2(b.competitorVideos + 1) / (1 + b.coveredByTarget) - a.medianScore * Math.log2(a.competitorVideos + 1) / (1 + a.coveredByTarget));
  // Evita unigramas contenidos en bigramas ya elegidos
  const picked: Opportunity[] = [];
  for (const o of opportunities) {
    if (picked.some((p) => p.term.split(' ').includes(o.term) || o.term.split(' ').includes(p.term) && p.competitorVideos === o.competitorVideos)) continue;
    picked.push(o);
    if (picked.length >= 20) break;
  }

  const bestDuration = bucket(compLong.length >= 10 ? compLong : compVideos, DURATION_LABELS, (v) => durationBucket(v.duration));
  const bestWeekdays = bucket(compVideos, WEEKDAYS, (v) => partsInTz(v.publishedAt).wd);
  const titlePatterns = { outliers: titleStats(compVideos.filter((v) => v.score >= 2)), rest: titleStats(compVideos.filter((v) => v.score < 2)) };

  // Recomendaciones heurísticas
  const recs: CompetitionAnalysis['recommendations'] = [];
  const fmt = num;
  const uncovered = picked.filter((o) => o.coveredByTarget === 0).slice(0, 5);
  if (uncovered.length)
    recs.push({
      kind: 'topic',
      title: `Temas con tracción que ${target ? 'no has tocado' : 'funcionan en el nicho'}`,
      detail: uncovered.map((o) => `«${o.term}» (×${o.medianScore.toFixed(1)} sobre la media, ${o.competitorVideos} vídeos)`).join(' · '),
    });
  const bd = [...bestDuration].filter((b) => b.count >= 3).sort((a, b) => b.medianScore - a.medianScore)[0];
  if (bd) recs.push({ kind: 'format', title: `Duración ganadora: ${bd.label}`, detail: `Los vídeos de ${bd.label} de la competencia rinden ×${bd.medianScore.toFixed(2)} sobre su media (${bd.count} vídeos, mediana ${fmt(bd.medianViews)} vistas).` });
  const bw = [...bestWeekdays].filter((b) => b.count >= 3).sort((a, b) => b.medianScore - a.medianScore)[0];
  if (bw) recs.push({ kind: 'cadence', title: `Mejor día para publicar: ${bw.label}`, detail: `Los vídeos publicados en ${bw.label} rinden ×${bw.medianScore.toFixed(2)} sobre la media del canal (hora de Madrid).` });
  const compCadence = median(rows.map((r) => r.uploadsPerWeek));
  if (targetRow && compCadence > 0) {
    if (targetRow.uploadsPerWeek < compCadence * 0.7)
      recs.push({ kind: 'cadence', title: 'Sube la frecuencia de publicación', detail: `Publicas ${targetRow.uploadsPerWeek.toFixed(1)} vídeos/semana frente a ${compCadence.toFixed(1)} de mediana en la competencia.` });
    else recs.push({ kind: 'cadence', title: 'Tu frecuencia es competitiva', detail: `${targetRow.uploadsPerWeek.toFixed(1)} vídeos/semana frente a ${compCadence.toFixed(1)} de mediana en la competencia.` });
  }
  const tp = titlePatterns;
  const titleTips: string[] = [];
  if (tp.outliers.withNumber - tp.rest.withNumber >= 10) titleTips.push(`los outliers usan números más a menudo (${tp.outliers.withNumber}% vs ${tp.rest.withNumber}%)`);
  if (tp.outliers.withQuestion - tp.rest.withQuestion >= 8) titleTips.push(`más preguntas (${tp.outliers.withQuestion}% vs ${tp.rest.withQuestion}%)`);
  if (tp.outliers.withCaps - tp.rest.withCaps >= 10) titleTips.push(`más palabras en MAYÚSCULAS (${tp.outliers.withCaps}% vs ${tp.rest.withCaps}%)`);
  if (Math.abs(tp.outliers.avgLength - tp.rest.avgLength) >= 6) titleTips.push(`títulos ${tp.outliers.avgLength > tp.rest.avgLength ? 'más largos' : 'más cortos'} (${tp.outliers.avgLength} vs ${tp.rest.avgLength} caracteres)`);
  if (titleTips.length) recs.push({ kind: 'title', title: 'Patrones de título en los outliers', detail: 'En la competencia, ' + titleTips.join(', ') + '.' });
  const shortsComp = median(rows.map((r) => r.shortsShare));
  if (shortsComp > 0.3 && targetRow && targetRow.shortsShare < 0.1)
    recs.push({ kind: 'format', title: 'La competencia apuesta por Shorts', detail: `De mediana, el ${Math.round(shortsComp * 100)}% de sus subidas son Shorts y tú apenas publicas.` });
  const leader = [...rows].sort((a, b) => b.viewsPerSub - a.viewsPerSub)[0];
  if (leader) recs.push({ kind: 'general', title: `Canal a estudiar: ${leader.title}`, detail: `Mejor ratio vistas/sub de la competencia (${(leader.viewsPerSub * 100).toFixed(0)}% de sus subs ven cada vídeo) con ${leader.uploadsPerWeek.toFixed(1)} vídeos/semana.` });

  return {
    generatedAt: new Date().toISOString(),
    target: targetRow,
    rows,
    topOutliers,
    opportunities: picked,
    bestDuration,
    bestWeekdays,
    titlePatterns,
    recommendations: recs,
  };
}
