#!/usr/bin/env node
// Consulta NicheStats desde la terminal, con resúmenes cortos pensados para agentes.
// Habla con la API local de la app: no lee claves ni la base de datos. Ayuda: node ns.mjs
import { parseArgs } from 'node:util';

const BASE = process.env.NICHESTATS_URL || 'http://localhost:4321';
const AYUDA = `Uso: node ns.mjs <orden>
  estado                              conexión, cuota gastada hoy e IA                      0 unidades
  historial                           búsquedas de nicho ya guardadas                       0
  nicho "<tema>" [--idioma es] [--formato long|medium|longOnly|shorts|all] [--dias 90]      102, o 204 en «long» (0 si se repite en 24 h)
  canal <@handle | URL | ID>          métricas, outliers y patrones de un canal             ≈9 la primera vez, 0-1 después
  outliers [--idioma es]              último feed de «Outliers del día» guardado            0
  proyectos                           proyectos y tarjetas por estado                       0
  tarjeta <idProyecto> "<título>" [--angulo "…"] [--miniatura "…"]   añade una idea al Kanban   0`;

const { values: o, positionals: [orden, a, b] } = parseArgs({
  allowPositionals: true,
  options: {
    idioma: { type: 'string', default: 'es' },
    formato: { type: 'string', default: 'long' },
    dias: { type: 'string', default: '90' },
    angulo: { type: 'string' },
    miniatura: { type: 'string' },
  },
});

async function api(ruta, datos) {
  let r;
  try {
    r = await fetch(BASE + ruta, datos && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos) });
  } catch {
    throw new Error(`NicheStats no responde en ${BASE}. Levántalo con: make up`);
  }
  const d = await r.json().catch(() => ({ error: `Respuesta no válida (${r.status})` }));
  if (d?.error) throw new Error(d.error);
  return d;
}

const n = (x) => (x == null ? '—' : Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 }).format(x));
const pct = (x) => `${Math.round((x ?? 0) * 100)} %`;
const url = (v) => `https://youtu.be/${v.id}`;
const falta = (que) => { throw new Error(`Falta ${que}.\n\n${AYUDA}`); };
const log = (...l) => console.log(l.join('\n'));

const ordenes = {
  async estado() {
    const s = await api('/api/status');
    log(
      `NicheStats en ${BASE}`,
      `Clave de YouTube: ${s.hasYoutubeKey ? 'sí' : 'falta (la pone el usuario en Ajustes o en .env)'}`,
      `Cuota de hoy: ${s.quota.used} de ${s.quota.limit} unidades`,
      `IA de la app: ${s.claude && s.claudeSession ? 'activada' : 'sin activar (opcional)'}`,
    );
  },
  async historial() {
    const l = await api('/api/niches');
    log(...(l.length ? l.map((x) => `${x.score}/100 · «${x.q}» · ${x.verdict} · ${x.params.language || 'cualquier idioma'} · ${x.createdAt.slice(0, 10)}`) : ['Aún no hay búsquedas guardadas.']));
  },
  async nicho() {
    if (!a) falta('el tema');
    const r = await api('/api/niche', { q: a, language: o.idioma, format: o.formato, publishedWithin: Number(o.dias) });
    const m = r.metrics;
    log(
      `«${r.params.q}»: ${m.score}/100 · ${m.verdict}`,
      `Demanda ${m.demand} · oportunidad para canales pequeños ${m.opportunity} · canales nuevos ${m.freshness} · competencia ${m.competition} (sobre 100)`,
      `${r.videos.length} vídeos de ${r.channels.length} canales · mediana ${n(m.medianViews)} vistas · ${pct(m.bigChannelShare)} de canales grandes`,
      ...m.insights.map((i) => `- ${i}`),
      '', 'Vídeos outlier (vistas ÷ suscriptores):',
      ...[...r.videos].sort((x, y) => y.ratio - x.ratio).slice(0, 12).map((v) => `- ×${n(v.ratio)} · ${n(v.views)} vistas · «${v.title}» · ${v.channelTitle} (${n(v.channelSubs)} subs) · ${url(v)}`),
      '', `Palabras clave: ${r.keywords.slice(0, 15).map((k) => k.term).join(', ')}`,
      `Búsquedas parecidas: ${r.suggestions.join(', ')}`,
      `Datos del ${r.fetchedAt.slice(0, 10)}${r.fromCache ? ' (guardados, 0 unidades)' : ''}`,
    );
  },
  async canal() {
    if (!a) falta('el canal');
    const r = await api(`/api/channel?q=${encodeURIComponent(a)}`);
    const { channel: c, kpis: k } = r;
    const tipo = (t, x) => `${t}: ${x.count} vídeos · mediana ${n(x.medianViews)} · ${x.outliers} outliers (${pct(x.outlierRate)}) · ${x.uploadsPerWeek.toFixed(1)} por semana`;
    const mejor = (l) => [...l].filter((x) => x.count >= 3).sort((x, y) => y.medianScore - x.medianScore)[0]?.label ?? 'sin datos';
    log(
      `${c.title} (${c.handle ?? c.id}) · ${n(c.subscribers)} suscriptores · ${n(c.views)} vistas · creado el ${c.publishedAt.slice(0, 10)}`,
      `Vistas al mes (estimación): ${n(k.estMonthlyViews)} · último vídeo hace ${Math.round(k.lastUploadDaysAgo)} días`,
      tipo('Largos', r.long), tipo('Shorts', r.shorts),
      `Mejor día: ${mejor(r.byWeekday)} · mejor duración: ${mejor(r.byDuration)}`,
      `Vídeos guardados: ${r.sync.loaded} de ${r.sync.total}${r.sync.backfilling ? ' (el resto se está descargando)' : ''}`,
      '', 'Outliers (frente a sus vídeos vecinos):',
      ...r.outliers.slice(0, 12).map((v) => `- ×${v.score.toFixed(1)} · ${n(v.views)} vistas · «${v.title}» · ${v.isShort ? 'Short' : `${Math.round(v.duration / 60)} min`} · ${v.publishedAt.slice(0, 10)} · ${url(v)}`),
      '', `Palabras que más rinden: ${[...r.keywords].sort((x, y) => y.medianScore - x.medianScore).slice(0, 12).map((x) => `${x.term} (×${x.medianScore.toFixed(1)})`).join(', ')}`,
    );
  },
  async outliers() {
    const r = await api(`/api/discover?lang=${encodeURIComponent(o.idioma)}`);
    if (!r.feed) return log('Aún no hay outliers en ese idioma. Se generan desde Niche Finder → Outliers del día (≈1.000 unidades).');
    log(`Outliers del ${r.feed.day} en «${r.feed.lang}»`);
    for (const [cat, l] of Object.entries(r.feed.porCategoria))
      log('', `${cat}:`, ...l.slice(0, 8).map(({ video: v, channel: c, ratio }) => `- ×${n(ratio)} · ${n(v.views)} vistas · «${v.title}» · ${c.title} (canal de ${Math.round(c.ageDays)} días) · ${url(v)}`));
  },
  async proyectos() {
    const l = await api('/api/projects');
    log(...(l.length ? l.map((p) => `${p.id} · ${p.name} · ${p.channel?.title ?? 'sin canal'} · ${Object.entries(p.counts).filter(([, x]) => x).map(([k, x]) => `${k} ${x}`).join(', ') || 'sin tarjetas'}`) : ['Aún no hay proyectos. Se crean en la app, en Proyectos.']));
  },
  async tarjeta() {
    if (!a || !b) falta('el id del proyecto o el título');
    const [t] = await api(`/api/projects/${encodeURIComponent(a)}/items`, { title: b, angle: o.angulo, thumbnail: o.miniatura });
    log(`Añadida a Ideas: «${t.title}» · ${BASE}/projects/${a}`);
  },
};

if (!Object.hasOwn(ordenes, orden ?? '')) {
  console.log(AYUDA);
  process.exit(orden ? 1 : 0);
}
await ordenes[orden]().catch((e) => {
  console.error(`✖ ${e.message}`);
  process.exit(1);
});
