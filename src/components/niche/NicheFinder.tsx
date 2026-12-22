import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, Bookmark, Compass, LineChart, Loader2, Search, SlidersHorizontal, SquarePlus, Trash2 } from 'lucide-react';
import { CartesianGrid, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from 'recharts';
import { api } from '@/lib/api';
import type { NicheResult, NicheSearchParams, SavedNiche } from '@/lib/types';
import { ago, mult, num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import { ChannelAvatar, Empty, Hint, ScoreBadge } from '@/components/app/shared';
import { AddToBoardDialog } from '@/components/board/AddToBoard';
import { NICHE_CATEGORIES, categoryQuery } from '@/lib/niches';
import { LANGUAGES } from '@/lib/languages';
import DailyOutliers, { type DiscoverState } from './DailyOutliers';
import OutlierCard from './OutlierCard';

const DEFAULTS: NicheSearchParams = { q: '', publishedWithin: 90, format: 'long', order: 'viewCount', language: 'es', region: '', pages: 1 };

const DURATIONS: [NicheSearchParams['format'], string][] = [
  ['long', 'Cualquier duración (+4 min)'],
  ['medium', '4–20 min'],
  ['longOnly', '+20 min'],
  ['all', 'Largos y Shorts'],
];
const FORMAT_LABEL: Record<string, string> = { long: 'Vídeos largos', medium: '4–20 min', longOnly: '+20 min', shorts: 'Shorts', all: 'Todo' };
export const formatLabel = (f?: string) => FORMAT_LABEL[f ?? 'all'] ?? 'Todo';
const PERIODS: [string, string][] = [['7', 'Última semana'], ['30', 'Último mes'], ['90', 'Últimos 3 meses'], ['365', 'Último año'], ['0', 'Siempre']];
const LANGS: [string, string][] = [...LANGUAGES.map((l): [string, string] => [l.code, l.label]), ['any', 'Cualquier idioma']];
const REGIONS: [string, string][] = [['any', 'Global'], ['ES', 'España'], ['MX', 'México'], ['AR', 'Argentina'], ['CO', 'Colombia'], ['US', 'EE. UU.'], ['GB', 'Reino Unido'], ['BR', 'Brasil'], ['PT', 'Portugal'], ['IT', 'Italia'], ['FR', 'Francia'], ['DE', 'Alemania'], ['JP', 'Japón']];
const label = (opts: [string, string][], v: string) => opts.find((o) => o[0] === v)?.[1] ?? v;

/** Tono de una puntuación 0-100: verde (buena), ámbar (media) o naranja (difícil). */
function scoreTone(s: number) {
  if (s >= 70) return { ring: '#199e70', chip: 'bg-good/15 text-good' };
  if (s >= 50) return { ring: '#c98500', chip: 'bg-warn/15 text-warn' };
  return { ring: '#d95926', chip: 'bg-hot/15 text-hot' };
}

type Tab = 'buscar' | 'outliers';

export default function NicheFinder() {
  const [p, setP] = useState<NicheSearchParams>(DEFAULTS);
  const [res, setRes] = useState<NicheResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<SavedNiche[]>([]);
  const [discover, setDiscover] = useState<DiscoverState | null>(null);
  // La pestaña sale de la URL después de montar, para que el HTML del servidor y el del navegador coincidan
  const [tab, setTabState] = useState<Tab>('buscar');

  const loadHistory = () => api<SavedNiche[]>('/api/niches', { silent: true }).then(setHistory).catch(() => {});

  useEffect(() => {
    loadHistory();
    api<DiscoverState>('/api/discover', { silent: true }).then(setDiscover).catch(() => {});
    const sp = new URLSearchParams(location.search);
    if (sp.get('tab') === 'outliers') setTabState('outliers');
    const id = sp.get('id');
    const q = sp.get('q');
    if (id) open(id);
    else if (q) run({ ...DEFAULTS, q });
  }, []);

  function setTab(t: Tab) {
    setTabState(t);
    window.history.replaceState(null, '', t === 'outliers' ? '?tab=outliers' : location.pathname);
  }

  async function run(params = p, refresh = false) {
    if (!params.q.trim()) return;
    setP(params);
    setLoading(true);
    try {
      const r = await api<NicheResult>('/api/niche', { body: { ...params, refresh } });
      setRes(r);
      window.history.replaceState(null, '', `?id=${r.id}`);
      if (r.fromCache) toast.info('Búsqueda recuperada de la base de datos: 0 unidades');
      loadHistory();
    } catch {
    } finally {
      setLoading(false);
    }
  }

  async function open(id: string) {
    setLoading(true);
    try {
      const r = await api<NicheResult>(`/api/niche?id=${id}`);
      setRes(r);
      setP({ ...DEFAULTS, ...r.params });
      window.history.replaceState(null, '', `?id=${r.id}`);
    } catch {
    } finally {
      setLoading(false);
    }
  }

  function back() {
    setRes(null);
    setP({ ...p, q: '' });
    window.history.replaceState(null, '', location.pathname);
  }

  async function toggleSave() {
    if (!res) return;
    const saved = !res.saved;
    await api(`/api/niches/${res.id}`, { method: 'PATCH', body: { saved } });
    setRes({ ...res, saved });
    toast.success(saved ? 'Nicho guardado' : 'Quitado de guardados');
    loadHistory();
  }

  async function remove(id: string) {
    await api(`/api/niches/${id}`, { method: 'DELETE' });
    setHistory((s) => s.filter((x) => x.id !== id));
  }

  if (res)
    return (
      <div className={cn('mx-auto max-w-[1180px] space-y-5 transition-opacity', loading && 'pointer-events-none opacity-50')}>
        <SearchForm p={p} setP={setP} loading={loading} onSubmit={() => run()} compact onBack={back} />
        <Result res={res} onSave={toggleSave} onRefresh={() => run({ ...DEFAULTS, ...res.params }, true)} onSearch={(q) => run({ ...p, q })} />
      </div>
    );

  const feed = discover?.feed;
  const hotCount = feed && discover?.today ? feed.nuevos.length + feed.grandes.length : 0;

  return (
    <div className="mx-auto max-w-[1180px] space-y-6">
      <header className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Niche Finder</h1>
          <p className="text-muted-foreground">Mide si un tema tiene demanda y si los canales pequeños consiguen viralizar en él.</p>
        </div>
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList variant="line">
            <TabsTrigger value="buscar">Buscar</TabsTrigger>
            <TabsTrigger value="outliers" data-tour="daily-outliers">
              Outliers del día
              {hotCount > 0 && <span className="rounded-full bg-hot/15 px-1.5 text-xs font-medium text-hot">{hotCount} hoy</span>}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </header>

      {tab === 'outliers' ? (
        <DailyOutliers onState={setDiscover} />
      ) : (
        <>
          <SearchForm p={p} setP={setP} loading={loading} onSubmit={() => run()} onQuick={(q) => run({ ...p, q })} />
          {loading ? (
            <div className="grid gap-4 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-2xl border bg-card" />
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-start gap-5">
              <HistoryList items={history} onOpen={(n) => open(n.id)} onRemove={remove} />
              <HotToday state={discover} onMore={() => setTab('outliers')} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------- Buscador
function SearchForm({
  p,
  setP,
  loading,
  onSubmit,
  onQuick,
  compact,
  onBack,
}: {
  p: NicheSearchParams;
  setP: (p: NicheSearchParams) => void;
  loading: boolean;
  onSubmit: () => void;
  onQuick?: (q: string) => void;
  compact?: boolean;
  onBack?: () => void;
}) {
  const searches = p.format === 'long' ? 2 : 1;
  const cost = (100 + 2) * p.pages * searches;
  const isShorts = p.format === 'shorts';
  const summary = [formatLabel(p.format), label(PERIODS, String(p.publishedWithin)), label(LANGS, p.language || 'any')].join(' · ');

  const input = (
    <label className={cn('flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border bg-background px-3.5 focus-within:ring-3 focus-within:ring-ring/40', compact ? 'h-10' : 'h-12')}>
      <Search className="size-4 shrink-0 text-muted-foreground" />
      <span className="sr-only">Tema</span>
      <input
        value={p.q}
        onChange={(e) => setP({ ...p, q: e.target.value })}
        placeholder="Un tema: historia militar, true crime, finanzas personales…"
        className={cn('min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground', compact ? 'text-[15px]' : 'text-base')}
      />
      {compact && <span className="hidden shrink-0 text-xs text-muted-foreground md:inline">{summary}</span>}
    </label>
  );
  const submit = (
    <Button type="submit" disabled={loading || !p.q.trim()} className={cn('bg-[#199e70] text-white hover:bg-[#199e70]/90', compact ? 'h-10 px-4' : 'h-12 px-5')}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : <Compass className="size-4" />} Analizar
    </Button>
  );
  const more = (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size={compact ? 'icon' : 'sm'} className={compact ? 'size-10' : 'text-muted-foreground'} aria-label="Filtros">
          <SlidersHorizontal className="size-4" /> {!compact && 'Más filtros'}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        {compact && (
          <>
            <Field label="Formato">
              <FormatToggle p={p} setP={setP} />
            </Field>
            <Field label="Publicado">
              <Choice value={String(p.publishedWithin)} onChange={(v) => setP({ ...p, publishedWithin: +v })} options={PERIODS} />
            </Field>
            <Field label="Idioma">
              <Choice value={p.language || 'any'} onChange={(v) => setP({ ...p, language: v === 'any' ? '' : v })} options={LANGS} />
            </Field>
          </>
        )}
        <Field label="Duración">
          <Choice value={isShorts ? 'shorts' : p.format} onChange={(v) => setP({ ...p, format: v as NicheSearchParams['format'] })} options={isShorts ? [['shorts', 'Solo Shorts']] : DURATIONS} disabled={isShorts} />
        </Field>
        <Field label="Orden">
          <Choice value={p.order} onChange={(v) => setP({ ...p, order: v as any })} options={[['viewCount', 'Más vistas'], ['relevance', 'Relevancia'], ['date', 'Más recientes']]} />
        </Field>
        <Field label="Región">
          <Choice value={p.region || 'any'} onChange={(v) => setP({ ...p, region: v === 'any' ? '' : v })} options={REGIONS} />
        </Field>
        <Field label="Muestra">
          <Choice value={String(p.pages)} onChange={(v) => setP({ ...p, pages: +v })} options={[['1', `${50 * searches} vídeos`], ['2', `${100 * searches} vídeos`], ['3', `${150 * searches} vídeos`]]} />
        </Field>
        <p className="border-t pt-3 text-xs text-muted-foreground">Coste ≈ {cost} unidades · gratis si repites la búsqueda en 24 h</p>
      </PopoverContent>
    </Popover>
  );

  if (compact)
    return (
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <Button type="button" variant="outline" size="icon" className="size-10 shrink-0" onClick={onBack} aria-label="Volver al Niche Finder">
          <ArrowLeft className="size-4" />
        </Button>
        {input}
        {more}
        {submit}
      </form>
    );

  return (
    <section data-tour="niche-search" className="space-y-3.5 rounded-2xl border bg-card p-5">
      <form
        className="flex flex-wrap gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {input}
        {submit}
      </form>
      <div data-tour="niche-filters" className="flex flex-wrap items-center gap-2 text-sm">
        <FormatToggle p={p} setP={setP} />
        <Choice value={String(p.publishedWithin)} onChange={(v) => setP({ ...p, publishedWithin: +v })} options={PERIODS} />
        <Choice value={p.language || 'any'} onChange={(v) => setP({ ...p, language: v === 'any' ? '' : v })} options={LANGS} />
        {more}
        <span className="ml-auto text-xs text-muted-foreground">≈ {cost} unidades · gratis si la repites en 24 h</span>
      </div>
      {onQuick && (
        <div data-tour="niche-chips" className="flex flex-wrap items-center gap-1.5 border-t pt-3">
          <span className="mr-1 text-xs text-muted-foreground">Prueba con</span>
          {NICHE_CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              disabled={loading}
              onClick={() => onQuick(categoryQuery(c, p.language || 'es'))}
              className="rounded-full border px-3 py-1 text-[13px] transition-colors hover:border-foreground/40 hover:bg-muted"
              title={`Buscar «${categoryQuery(c, p.language || 'es')}» con estos filtros`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function FormatToggle({ p, setP }: { p: NicheSearchParams; setP: (p: NicheSearchParams) => void }) {
  const value = p.format === 'shorts' ? 'shorts' : 'long';
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(v) => {
        if (!v || v === value) return;
        setP({ ...p, format: v === 'shorts' ? 'shorts' : 'long' });
      }}
    >
      <ToggleGroupItem value="long" className="px-3">
        Vídeos largos
      </ToggleGroupItem>
      <ToggleGroupItem value="shorts" className="px-3">
        Shorts
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

function Field({ label: l, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label className="text-sm font-normal text-muted-foreground">{l}</Label>
      {children}
    </div>
  );
}

function Choice({ value, onChange, options, disabled }: { value: string; onChange: (v: string) => void; options: [string, string][]; disabled?: boolean }) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger size="sm" className="h-8 min-w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ---------- Portada: tus nichos y lo que explota hoy
function HistoryList({ items, onOpen, onRemove }: { items: SavedNiche[]; onOpen: (n: SavedNiche) => void; onRemove: (id: string) => void }) {
  const [only, setOnly] = useState<'all' | 'saved'>('all');
  const [all, setAll] = useState(false);
  const list = only === 'saved' ? items.filter((n) => n.saved) : items;
  const shown = all ? list : list.slice(0, 8);
  return (
    <section className="min-w-0 flex-[3_1_440px] rounded-2xl border bg-card px-5 py-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="font-semibold">Tus nichos</h2>
        <ToggleGroup type="single" variant="outline" size="sm" value={only} onValueChange={(v) => v && setOnly(v as any)}>
          <ToggleGroupItem value="all" className="h-7 px-2.5 text-xs">
            Todos
          </ToggleGroupItem>
          <ToggleGroupItem value="saved" className="h-7 px-2.5 text-xs">
            Guardados
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {list.length === 0 && <p className="border-t py-4 text-sm text-muted-foreground">{only === 'saved' ? 'Guarda un nicho después de analizarlo para tenerlo aquí.' : 'Aún no has buscado nada. Las búsquedas se guardan y se abren sin gastar cuota.'}</p>}
      {shown.map((n) => {
        const tone = scoreTone(n.score);
        return (
          <div key={n.id} className="group flex items-center gap-3 border-t py-2">
            <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onOpen(n)}>
              <span className={cn('w-10 shrink-0 rounded-lg py-0.5 text-center font-semibold tabular-nums', tone.chip)}>{Math.round(n.score)}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium group-hover:underline">
                  {n.saved && <Bookmark className="mr-1 inline size-3 fill-current text-muted-foreground" />}
                  {n.q}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {n.verdict} · {formatLabel((n.params as any)?.format)}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{ago(n.createdAt)}</span>
            </button>
            <Button size="icon-xs" variant="ghost" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => onRemove(n.id)} aria-label={`Borrar «${n.q}»`}>
              <Trash2 className="size-3" />
            </Button>
          </div>
        );
      })}
      {list.length > 8 && (
        <button type="button" onClick={() => setAll(!all)} className="mt-1 text-sm text-info hover:underline">
          {all ? 'Ver menos' : `Ver los ${list.length}`}
        </button>
      )}
    </section>
  );
}

function HotToday({ state, onMore }: { state: DiscoverState | null; onMore: () => void }) {
  const feed = state?.feed;
  const top = feed ? [...feed.nuevos, ...feed.grandes].sort((a, b) => b.ratio - a.ratio).slice(0, 4) : [];
  return (
    <section className="flex min-w-0 flex-[2_1_320px] flex-col gap-3 rounded-2xl border bg-card px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{state?.today ? 'Explotando hoy' : 'Outliers del día'}</h2>
        <button type="button" onClick={onMore} className="text-sm text-info hover:underline">
          {feed ? `Ver los ${feed.nuevos.length + feed.grandes.length}` : 'Abrir'}
        </button>
      </div>
      {!feed && <p className="text-sm text-muted-foreground">Vídeos de canales faceless que están explotando en los últimos 3 días. Ábrelo para generarlo.</p>}
      {feed && !state?.today && <p className="-mt-2 text-xs text-muted-foreground">Del {new Date(feed.day + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' })}</p>}
      {top.map((x) => (
        <button key={x.video.id} type="button" onClick={onMore} className="flex gap-3 text-left">
          <img src={x.video.thumbnail} alt="" loading="lazy" className="aspect-video w-24 shrink-0 rounded-lg bg-muted object-cover" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="line-clamp-2 text-[13px] leading-snug font-medium">{x.video.title}</span>
            <span className="truncate text-xs text-muted-foreground">
              <b className="font-semibold text-hot">{mult(x.ratio)}</b> · {x.channel.title} · {num(x.channel.subscribers)} subs
            </span>
          </span>
        </button>
      ))}
    </section>
  );
}

// ---------- Resultado
const METERS = (r: NicheResult) => {
  const m = r.metrics;
  const lvl = (v: number, masc = false) => (v >= 67 ? (masc ? 'Alto' : 'Alta') : v >= 34 ? (masc ? 'Medio' : 'Media') : masc ? 'Bajo' : 'Baja');
  const good = (v: number) => (v >= 67 ? 'text-good' : v >= 34 ? 'text-warn' : 'text-hot');
  return [
    { label: 'Demanda', value: m.demand, color: '#3987e5', level: lvl(m.demand), tone: good(m.demand), hint: `Mediana de ${num(m.medianViews)} vistas por vídeo` },
    { label: 'Hueco para canales pequeños', value: m.opportunity, color: '#199e70', level: lvl(m.opportunity, true), tone: good(m.opportunity), hint: `${m.smallChannelHits} virales de canales con menos de 100K` },
    { label: 'Canales nuevos con tracción', value: m.freshness, color: '#9085e9', level: lvl(m.freshness, true), tone: good(m.freshness), hint: m.newChannelHits === 1 ? '1 canal de menos de un año' : `${m.newChannelHits} canales de menos de un año` },
    { label: 'Competencia', value: m.competition, color: '#d95926', level: lvl(m.competition), tone: good(100 - m.competition), hint: `El ${Math.round(m.bigChannelShare * 100)} % de los resultados son de canales de +1M` },
  ];
};

function Result({ res, onSave, onRefresh, onSearch }: { res: NicheResult; onSave: () => void; onRefresh: () => void; onSearch: (q: string) => void }) {
  const m = res.metrics;
  const tone = scoreTone(m.score);
  const insights = m.insights.filter((i) => !/^Mediana de/i.test(i));
  return (
    <>
      <section className="flex flex-wrap gap-5 rounded-2xl border bg-card p-6">
        <div className="flex min-w-72 flex-1 flex-col gap-3.5">
          <div className="flex items-center gap-4">
            <div role="img" aria-label={`Puntuación ${m.score} de 100`} className="flex size-24 shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(${tone.ring} 0 ${m.score}%, var(--muted) ${m.score}% 100%)` }}>
              <span className="flex size-[78px] items-center justify-center rounded-full bg-card text-3xl font-semibold tracking-tight tabular-nums">{m.score}</span>
            </div>
            <div className="min-w-0">
              <div className="text-xl leading-tight font-semibold tracking-tight">{m.verdict}</div>
              <div className="text-muted-foreground">
                «{res.params.q}» · {res.videos.length} vídeos de {m.distinctChannels} canales
              </div>
            </div>
          </div>
          {insights.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {insights.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant={res.saved ? 'secondary' : 'default'} onClick={onSave}>
              <Bookmark className={cn('size-4', res.saved && 'fill-current')} /> {res.saved ? 'Guardado' : 'Guardar nicho'}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={`/boards/new?idea=${encodeURIComponent(res.params.q)}`}>
                <SquarePlus className="size-4 text-pink" /> Crear panel con este nicho
              </a>
            </Button>
            <span className="text-xs text-muted-foreground">
              {res.fromCache ? `De la base de datos, ${ago(res.fetchedAt)} · 0 unidades` : `Recién buscado · ${res.quotaUsed} unidades`} ·{' '}
              <button type="button" onClick={onRefresh} className="text-info hover:underline" title="Repetir la búsqueda con datos frescos (gasta cuota)">
                Actualizar
              </button>
            </span>
          </div>
        </div>
        <div className="grid min-w-80 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
          {METERS(res).map((x) => (
            <div key={x.label} className="flex flex-col gap-2 rounded-xl bg-muted/60 p-3.5">
              <div className="flex items-center gap-2">
                <span className="flex size-[26px] items-center justify-center rounded-lg" style={{ background: `${x.color}26` }}>
                  <span className="size-2.5 rounded-[3px]" style={{ background: x.color }} />
                </span>
                <span className="flex-1 text-[13px] font-medium">{x.label}</span>
                <span className={cn('text-[13px] font-semibold', x.tone)}>{x.level}</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted">
                <div className="h-1.5 rounded-full" style={{ width: `${x.value}%`, background: x.color }} />
              </div>
              <div className="text-xs text-muted-foreground">{x.hint}</div>
            </div>
          ))}
        </div>
      </section>

      {res.suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">Búsquedas parecidas</span>
          {res.suggestions.slice(0, 8).map((s) => (
            <button key={s} type="button" onClick={() => onSearch(s)} className="rounded-full border bg-card px-3 py-0.5 text-[13px] hover:border-foreground/40">
              {s}
            </button>
          ))}
        </div>
      )}

      <Results res={res} />
    </>
  );
}

const scatterConfig = { videos: { label: 'Vídeos', color: 'var(--chart-1)' } } satisfies ChartConfig;

function Results({ res }: { res: NicheResult }) {
  const [tab, setTab] = useState('videos');
  const [maxSubs, setMaxSubs] = useState('any');
  const [sort, setSort] = useState<'ratio' | 'views' | 'viewsPerDay'>('ratio');
  const [limit, setLimit] = useState(24);
  const [boardFor, setBoardFor] = useState<{ id: string; title: string } | null>(null);

  const vids = useMemo(() => {
    let v = res.videos;
    if (maxSubs !== 'any') v = v.filter((x) => x.channelSubs <= +maxSubs);
    return [...v].sort((a, b) => b[sort] - a[sort]);
  }, [res, maxSubs, sort]);

  const scatter = res.videos.map((v) => ({ x: Math.max(100, v.channelSubs), y: Math.max(100, v.views), title: v.title, channel: v.channelTitle, ratio: v.ratio }));

  return (
    <>
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b">
          <TabsList variant="line" className="-mb-px">
            <TabsTrigger value="videos">Vídeos outlier</TabsTrigger>
            <TabsTrigger value="channels">Canales · {res.channels.length}</TabsTrigger>
            <TabsTrigger value="map">Mapa</TabsTrigger>
            <TabsTrigger value="keywords">Palabras clave</TabsTrigger>
          </TabsList>
          {tab === 'videos' && (
            <div className="flex flex-wrap items-center gap-2 pb-1.5">
              <Choice value={maxSubs} onChange={setMaxSubs} options={[['any', 'Canales de cualquier tamaño'], ['10000', 'Canales hasta 10K'], ['50000', 'Canales hasta 50K'], ['100000', 'Canales hasta 100K'], ['500000', 'Canales hasta 500K']]} />
              <Choice value={sort} onChange={(v) => setSort(v as any)} options={[['ratio', 'Ordenar: más ×'], ['views', 'Ordenar: más vistas'], ['viewsPerDay', 'Ordenar: vistas al día']]} />
            </div>
          )}
        </div>

        <TabsContent value="videos" className="mt-5">
          {vids.length === 0 ? (
            <Empty title="Ningún vídeo con estos filtros" />
          ) : (
            <>
              <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {vids.slice(0, limit).map((v) => (
                  <OutlierCard
                    key={v.id}
                    v={v}
                    ratio={v.ratio}
                    meta={
                      <>
                        <a href={`/channel?q=${v.channelId}`} className="hover:underline">
                          {v.channelTitle}
                        </a>{' '}
                        · {num(v.channelSubs)} subs
                        {(Date.now() - +new Date(v.channelCreated)) / 86400_000 < 365 && <span className="text-good"> · canal nuevo</span>}
                        <br />
                        {num(v.views)} vistas · {ago(v.publishedAt)}
                      </>
                    }
                    actions={
                      <>
                        <Hint content="Analizar canal">
                          <Button size="icon-xs" variant="secondary" asChild>
                            <a href={`/channel?q=${v.channelId}`} aria-label="Analizar canal">
                              <LineChart className="size-3" />
                            </a>
                          </Button>
                        </Hint>
                        <Hint content="Añadir el canal a un panel">
                          <Button size="icon-xs" variant="secondary" onClick={() => setBoardFor({ id: v.channelId, title: v.channelTitle })} aria-label="Añadir el canal a un panel">
                            <SquarePlus className="size-3" />
                          </Button>
                        </Hint>
                      </>
                    }
                  />
                ))}
              </div>
              {vids.length > limit && (
                <div className="mt-6 flex justify-center">
                  <Button variant="outline" onClick={() => setLimit(limit + 24)}>
                    Ver más ({vids.length - limit})
                  </Button>
                </div>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="channels" className="mt-5">
          <div className="overflow-hidden rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Canal</TableHead>
                  <TableHead className="text-right">Subs</TableHead>
                  <TableHead className="text-right">Vídeos</TableHead>
                  <TableHead className="text-right">Vistas/vídeo</TableHead>
                  <TableHead className="text-right">Edad</TableHead>
                  <TableHead className="text-right">En resultados</TableHead>
                  <TableHead className="text-right">Mejor ×</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {res.channels.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="pl-4">
                      <a href={`/channel?q=${c.id}`} className="flex items-center gap-2.5 hover:underline">
                        <ChannelAvatar src={c.thumbnail} name={c.title} px={32} className="size-8" />
                        <span className="max-w-[260px] truncate font-medium">{c.title}</span>
                        {c.ageDays < 365 && <Badge className="bg-good/15 text-good">Nuevo</Badge>}
                      </a>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{num(c.subscribers)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(c.videoCount)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(c.avgViewsPerVideo)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{ago(c.publishedAt).replace('hace ', '')}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.appearances} · {num(c.resultViews)}
                    </TableCell>
                    <TableCell className="text-right">
                      <ScoreBadge score={c.bestRatio} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Hint content="Añadir a un panel">
                        <Button size="icon-sm" variant="ghost" onClick={() => setBoardFor({ id: c.id, title: c.title })} aria-label="Añadir a un panel">
                          <SquarePlus className="size-4" />
                        </Button>
                      </Hint>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="map" className="mt-5">
          <div className="rounded-2xl border bg-card p-5">
            <div className="font-medium">Vistas del vídeo frente a suscriptores del canal</div>
            <p className="mb-4 text-sm text-muted-foreground">Escala logarítmica. Los puntos de arriba a la izquierda son vídeos de canales pequeños con muchas vistas: la señal de oportunidad.</p>
            <ChartContainer config={scatterConfig} className="h-[420px] w-full">
              <ScatterChart margin={{ top: 10, right: 20, bottom: 20, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.4} />
                <XAxis type="number" dataKey="x" scale="log" domain={['auto', 'auto']} tickFormatter={(v) => num(v)} name="Subs" label={{ value: 'Suscriptores del canal', position: 'insideBottom', offset: -10, fill: 'var(--muted-foreground)', fontSize: 12 }} />
                <YAxis type="number" dataKey="y" scale="log" domain={['auto', 'auto']} tickFormatter={(v) => num(v)} name="Vistas" width={50} />
                <ZAxis range={[60, 60]} />
                <ChartTooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ payload }) => {
                    const d = payload?.[0]?.payload;
                    if (!d) return null;
                    return (
                      <div className="max-w-xs rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
                        <div className="font-medium">{d.title}</div>
                        <div className="mt-1 text-muted-foreground">{d.channel}</div>
                        <div className="mt-1 tabular-nums">
                          {num(d.y)} vistas · {num(d.x)} subs · {mult(d.ratio)}
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter data={scatter} fill="var(--color-videos)" fillOpacity={0.8} stroke="var(--card)" strokeWidth={2} />
              </ScatterChart>
            </ChartContainer>
          </div>
        </TabsContent>

        <TabsContent value="keywords" className="mt-5">
          <div className="overflow-hidden rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Término en los títulos</TableHead>
                  <TableHead className="text-right">Vídeos</TableHead>
                  <TableHead className="text-right">Mediana de vistas</TableHead>
                  <TableHead className="text-right">× mediano</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {res.keywords.map((k) => (
                  <TableRow key={k.term}>
                    <TableCell className="pl-4 font-medium">{k.term}</TableCell>
                    <TableCell className="text-right tabular-nums">{k.count}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(k.medianViews)}</TableCell>
                    <TableCell className="text-right">
                      <ScoreBadge score={k.medianScore} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" asChild>
                        <a href={`/niche?q=${encodeURIComponent(k.term)}`}>Explorar</a>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
      {boardFor && <AddToBoardDialog open channelId={boardFor.id} title={boardFor.title} onOpenChange={(o) => !o && setBoardFor(null)} />}
    </>
  );
}
