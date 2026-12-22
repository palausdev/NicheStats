import { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, ArrowLeft, ChevronLeft, ChevronRight, LayoutGrid, List, Loader2, Search, Sparkles, SquarePlus, Star, Users } from 'lucide-react';
import { toast } from 'sonner';
import { openVideo } from '@/lib/video';
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import type { BucketStat, ChannelAnalysis, FavoriteChannel, FavoritesOverview, NicheChannel, ScoredVideo, TitleStats } from '@/lib/types';
import { ago, date, duration, money, mult, num, numFull, pct, ytChannel, ytVideo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import { Empty, ExtLink, Loading, Markdown, ScoreBadge, ChannelAvatar } from '@/components/app/shared';
import { AddToBoardDialog } from '@/components/board/AddToBoard';
import OutlierCard from '@/components/niche/OutlierCard';

interface Recent {
  id: string;
  title: string;
  thumbnail: string;
  at: string;
  favorite: boolean;
}

type View = 'home' | 'report' | 'compare';

const decimal = (n: number, d = 1) => n.toLocaleString('es', { maximumFractionDigits: d });
/** «1 al día», «1 cada 3 d» a partir de la mediana de días entre vídeos. */
const pace = (gap: number | null) => (gap == null ? '—' : gap < 1.5 ? '1 al día' : `1 cada ${decimal(gap, gap < 10 ? 1 : 0)} d`);
function growthText(g: FavoriteChannel['growth'] | ChannelAnalysis['kpis']['growth']) {
  if (!g || g.days < 0.5) return null;
  const d = `${Math.max(1, Math.round(g.days))} d`;
  if (g.subs) return `${g.subs > 0 ? '+' : ''}${num(g.subs)} subs en ${d}`;
  if (g.views) return `+${num(g.views)} vistas en ${d}`;
  return `sin cambios en ${d}`;
}

function StarIcon({ on, className }: { on: boolean; className?: string }) {
  return <Star className={cn('size-4', on ? 'fill-[#c98500] text-[#c98500]' : 'text-muted-foreground', className)} />;
}

export default function ChannelAnalyzer() {
  const [q, setQ] = useState('');
  const [a, setA] = useState<ChannelAnalysis | null>(null);
  const [view, setView] = useState<View>('home');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [favs, setFavs] = useState<FavoritesOverview | null>(null);
  const [rpm, setRpm] = useState(3);

  function loadStatus() {
    fetch('/api/status')
      .then((r) => r.json())
      .then((s) => {
        setRecent(s.recentChannels ?? []);
        setRpm(s.defaultRpm ?? 3);
      });
  }
  function loadFavs() {
    api<FavoritesOverview>('/api/channel/favorites', { silent: true })
      .then(setFavs)
      .catch(() => setFavs({ channels: [], outliers: [] }));
  }

  useEffect(() => {
    loadStatus();
    loadFavs();
    const sp = new URLSearchParams(location.search);
    const initial = sp.get('q');
    if (initial) run(initial);
    else if (sp.get('vista') === 'favoritos') setView('compare');
    const onPop = () => {
      const p = new URLSearchParams(location.search);
      if (p.get('q')) run(p.get('q')!, false, false);
      else {
        setA(null);
        setView(p.get('vista') === 'favoritos' ? 'compare' : 'home');
      }
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  // Mientras se descarga el historial en segundo plano, refrescamos desde la base de datos (sin cuota)
  useEffect(() => {
    if (!a?.sync.backfilling) return;
    const t = setTimeout(() => api<ChannelAnalysis>(`/api/channel?q=${a.channel.id}`, { silent: true }).then(setA).catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, [a]);

  async function run(input = q, force = false, push = true) {
    if (!input.trim()) return;
    force ? setRefreshing(true) : setLoading(true);
    setView('report');
    try {
      const r = await api<ChannelAnalysis>(`/api/channel?q=${encodeURIComponent(input.trim())}${force ? '&force=1' : ''}`);
      setA(r);
      setQ('');
      if (push && new URLSearchParams(location.search).get('q') !== r.channel.id) history.pushState(null, '', `?q=${r.channel.id}`);
      if (force) toast.success(r.sync.newVideos ? `${r.sync.newVideos} vídeo(s) nuevo(s)` : 'Canal actualizado: no hay vídeos nuevos');
      else if (r.sync.newVideos) toast.success(`${r.sync.newVideos} vídeo(s) nuevo(s) desde tu última visita`);
    } catch {
      if (!a) setView('home');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function go(v: View) {
    setView(v);
    setA(null);
    history.pushState(null, '', v === 'compare' ? '?vista=favoritos' : location.pathname);
    if (v === 'home') loadStatus();
    loadFavs();
  }

  async function toggleFavorite(id: string, favorite: boolean, title?: string) {
    try {
      await api('/api/channel/favorites', { body: { channelId: id, favorite } });
      setRecent((r) => r.map((x) => (x.id === id ? { ...x, favorite } : x)));
      setA((cur) => (cur && cur.channel.id === id ? { ...cur, favorite } : cur));
      if (!favorite) setFavs((f) => f && { channels: f.channels.filter((c) => c.id !== id), outliers: f.outliers.filter((v) => v.channelId !== id) });
      loadFavs();
      toast.success(favorite ? `${title ?? 'Canal'} añadido a favoritos: se revisará solo cada 30 min` : 'Quitado de favoritos');
    } catch {}
  }

  return (
    <div className="mx-auto max-w-[1180px]">
      {view === 'report' ? (
        <div className="space-y-5">
          <BackLink onClick={() => go('home')} />
          {loading && !a && <Loading label="Descargando el canal y sus vídeos (solo la primera vez)…" />}
          {a && (
            <div className={cn('space-y-5', loading && 'pointer-events-none opacity-50')}>
              <ChannelReport a={a} rpm={rpm} setRpm={setRpm} onFavorite={(f) => toggleFavorite(a.channel.id, f, a.channel.title)} refreshing={refreshing} onRefresh={() => run(a.channel.id, true, false)} />
            </div>
          )}
        </div>
      ) : view === 'compare' ? (
        <div className="space-y-5">
          <BackLink onClick={() => go('home')} />
          <CompareFavorites favs={favs} onOpen={(id) => run(id)} onUnfavorite={(id) => toggleFavorite(id, false)} />
        </div>
      ) : (
        <div className="space-y-6">
          <header>
            <h1 className="text-2xl font-semibold tracking-tight">Analizar canal</h1>
            <p className="text-muted-foreground">Estadísticas, outliers y patrones de cualquier canal. Lo que ya analizaste se abre al instante.</p>
          </header>
          <form
            data-tour="channel-search"
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run();
            }}
          >
            <label className="relative min-w-0 flex-1 basis-80">
              <span className="sr-only">Canal</span>
              <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-12 rounded-xl bg-card pl-10 text-base md:text-base" placeholder="URL del canal, @handle, ID o la URL de uno de sus vídeos" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <Button type="submit" size="lg" className="h-12 rounded-xl bg-[#d95926] px-5 text-white hover:bg-[#c24e20]" disabled={loading || !q.trim()}>
              {loading ? <Loader2 className="size-4 animate-spin" /> : null} Analizar
            </Button>
          </form>
          <Favorites favs={favs} onOpen={(id) => run(id)} onCompare={() => go('compare')} />
          <div className="flex flex-wrap items-start gap-5">
            {!!favs?.outliers.length && <FavoriteOutliers favs={favs} />}
            <RecentList recent={recent} onOpen={(id) => run(id)} onToggle={(r) => toggleFavorite(r.id, !r.favorite, r.title)} wide={!favs?.outliers.length} />
          </div>
        </div>
      )}
    </div>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-3.5" /> Analizar canal
    </button>
  );
}

// ---------- Inicio
function Favorites({ favs, onOpen, onCompare }: { favs: FavoritesOverview | null; onOpen: (id: string) => void; onCompare: () => void }) {
  return (
    <section aria-label="Favoritos" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <StarIcon on /> Favoritos
          <span className="text-sm font-normal text-muted-foreground">· se revisan solos cada 30 min</span>
        </h2>
        {(favs?.channels.length ?? 0) > 1 && (
          <button type="button" onClick={onCompare} className="text-sm text-info hover:underline">
            Comparar favoritos
          </button>
        )}
      </div>
      {favs === null ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl border bg-card" />
          ))}
        </div>
      ) : favs.channels.length === 0 ? (
        <div className="rounded-2xl border border-dashed px-5 py-6 text-sm text-muted-foreground">
          Marca un canal con la <Star className="inline size-3.5 -translate-y-px" /> para tenerlo aquí. Los favoritos se revisan solos cada 30 min por RSS (gratis; 1 unidad si hay vídeos nuevos) y verás sus outliers recientes sin abrirlos.
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
          {favs.channels.map((c) => (
            <FavoriteCard key={c.id} c={c} onOpen={() => onOpen(c.id)} />
          ))}
        </div>
      )}
    </section>
  );
}

function FavoriteCard({ c, onOpen }: { c: FavoriteChannel; onOpen: () => void }) {
  const growth = growthText(c.growth);
  return (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 text-left transition-colors hover:border-foreground/20">
      <span className="flex min-w-0 items-center gap-2.5">
        <ChannelAvatar src={c.thumbnail} name={c.title} px={40} className="size-10" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">{c.title}</span>
          <span className="text-xs text-muted-foreground">
            {c.hiddenSubscribers ? 'Subs ocultos' : `${num(c.subscribers)} subs`} · {numFull(c.videoCount)} vídeos
          </span>
        </span>
      </span>
      <span className="flex gap-5 text-xs">
        <span className="flex flex-col">
          <span className="text-muted-foreground">Crecimiento</span>
          <b className={cn('font-semibold tabular-nums', growth ? 'text-good' : 'font-normal text-muted-foreground')}>{growth ?? 'aún sin datos'}</b>
        </span>
        <span className="flex flex-col">
          <span className="text-muted-foreground">Último vídeo</span>
          <b className="font-semibold">{c.lastUploadDaysAgo == null ? '—' : ago(c.lastUploadDaysAgo)}</b>
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t pt-2.5 text-xs text-muted-foreground">
        <span className={cn('rounded-full px-2 font-medium', c.last7 ? 'bg-[#3987e5]/12 text-info' : 'bg-muted')}>{c.last7 ? `${c.last7} ${c.last7 === 1 ? 'vídeo' : 'vídeos'} en 7 d` : 'Nada en 7 d'}</span>
        {c.bestRecent != null && (
          <span>
            Mejor reciente <b className={cn('font-semibold tabular-nums', c.bestRecent >= 2 ? 'text-hot' : 'text-foreground')}>{mult(c.bestRecent)}</b>
          </span>
        )}
      </span>
    </button>
  );
}

function FavoriteOutliers({ favs }: { favs: FavoritesOverview }) {
  const [all, setAll] = useState(false);
  const list = all ? favs.outliers : favs.outliers.slice(0, 5);
  return (
    <section aria-label="Lo que mejor funciona en tus favoritos" className="min-w-0 flex-[3_1_440px] space-y-3 rounded-2xl border bg-card p-5">
      <div>
        <h2 className="font-semibold">Lo que mejor funciona en tus favoritos</h2>
        <p className="text-xs text-muted-foreground">Outliers de los últimos 14 días. El × compara sus vistas con lo normal en su canal.</p>
      </div>
      <div className="space-y-3">
        {list.map((v) => (
          <div key={v.id} className="flex items-center gap-3">
            <button type="button" title="Ver estadísticas del vídeo" onClick={() => openVideo(v.id)} className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-muted">
              <img src={v.thumbnail} alt="" loading="lazy" className="size-full object-cover" />
              <span className="absolute bottom-1 left-1 rounded bg-[#d95926] px-1 text-[11px] font-semibold text-white tabular-nums">{mult(v.score)}</span>
            </button>
            <div className="min-w-0 flex-1">
              <a href={ytVideo(v.id)} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm leading-snug font-medium hover:underline">
                {v.title}
              </a>
              <div className="text-xs text-muted-foreground">
                {v.channelTitle} · {num(v.views)} vistas · {ago(v.publishedAt)}
              </div>
            </div>
          </div>
        ))}
      </div>
      {favs.outliers.length > 5 && (
        <button type="button" onClick={() => setAll(!all)} className="text-sm text-info hover:underline">
          {all ? 'Ver menos' : `Ver los ${favs.outliers.length}`}
        </button>
      )}
    </section>
  );
}

function RecentList({ recent, onOpen, onToggle, wide }: { recent: Recent[]; onOpen: (id: string) => void; onToggle: (r: Recent) => void; wide: boolean }) {
  const [all, setAll] = useState(false);
  const list = all ? recent : recent.slice(0, 8);
  return (
    <section aria-label="Vistos recientemente" className={cn('min-w-0 rounded-2xl border bg-card px-5 pt-4 pb-3', wide ? 'w-full' : 'flex-[2_1_300px]')}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="font-semibold">Vistos recientemente</h2>
        <span className="text-xs text-muted-foreground">0 unidades</span>
      </div>
      {recent.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">Aún no has analizado ningún canal.</p>
      ) : (
        <div className={cn(wide && 'grid gap-x-6 sm:grid-cols-2')}>
          {list.map((r) => (
            <div key={r.id} className="flex items-center gap-2.5 border-t py-2">
              <ChannelAvatar src={r.thumbnail} name={r.title} px={28} className="size-7" />
              <button type="button" onClick={() => onOpen(r.id)} className="flex min-w-0 flex-1 flex-col text-left">
                <span className="truncate text-sm font-medium hover:underline">{r.title}</span>
                <span className="text-xs text-muted-foreground">visto {ago(r.at)}</span>
              </button>
              <Button size="icon-sm" variant="ghost" aria-pressed={r.favorite} aria-label={r.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'} title={r.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'} onClick={() => onToggle(r)}>
                <StarIcon on={r.favorite} />
              </Button>
            </div>
          ))}
        </div>
      )}
      {recent.length > 8 && (
        <button type="button" onClick={() => setAll(!all)} className="mt-1 text-sm text-info hover:underline">
          {all ? 'Ver menos' : `Ver los ${recent.length}`}
        </button>
      )}
    </section>
  );
}

// ---------- Comparar favoritos
type CompareKey = 'medianViews' | 'outlierRate' | 'pace' | 'subscribers';
function CompareFavorites({ favs, onOpen, onUnfavorite }: { favs: FavoritesOverview | null; onOpen: (id: string) => void; onUnfavorite: (id: string) => void }) {
  const [sort, setSort] = useState<CompareKey>('medianViews');
  const rows = useMemo(() => {
    const r = [...(favs?.channels ?? [])];
    const val = (c: FavoriteChannel) => (sort === 'pace' ? -(c.medianGapDays ?? 1e9) : c[sort]);
    return r.sort((x, y) => val(y) - val(x));
  }, [favs, sort]);
  const maxMedian = Math.max(1, ...rows.map((c) => c.medianViews));
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <StarIcon on className="size-5" /> Tus favoritos
          </h1>
          <p className="text-muted-foreground">Comparados con los datos guardados. Se revisan solos cada 30 min por RSS (gratis; 1 unidad si hay vídeos nuevos).</p>
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" value={sort} onValueChange={(v) => v && setSort(v as CompareKey)}>
          <ToggleGroupItem value="medianViews">Mediana</ToggleGroupItem>
          <ToggleGroupItem value="outlierRate">% outliers</ToggleGroupItem>
          <ToggleGroupItem value="pace">Ritmo</ToggleGroupItem>
          <ToggleGroupItem value="subscribers">Suscriptores</ToggleGroupItem>
        </ToggleGroup>
      </header>
      {favs === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        <Empty title="Aún no tienes favoritos">Abre un canal y pulsa «Añadir a favoritos», o marca la estrella en «Vistos recientemente».</Empty>
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Canal</TableHead>
                <TableHead className="text-right">Subs</TableHead>
                <TableHead className="w-[22%]">Mediana de vistas</TableHead>
                <TableHead className="text-right">Outliers</TableHead>
                <TableHead className="text-right">Ritmo</TableHead>
                <TableHead className="text-right">Vistas/mes</TableHead>
                <TableHead className="text-right">Último</TableHead>
                <TableHead className="w-12 pr-5">
                  <span className="sr-only">Favorito</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => {
                const g = growthText(c.growth);
                return (
                  <TableRow key={c.id}>
                    <TableCell className="pl-5">
                      <button type="button" onClick={() => onOpen(c.id)} className="flex items-center gap-2.5 text-left">
                        <ChannelAvatar src={c.thumbnail} name={c.title} px={32} className="size-8" />
                        <span className="flex flex-col">
                          <span className="font-medium hover:underline">{c.title}</span>
                          <span className={cn('text-xs', g ? 'text-good' : 'text-muted-foreground')}>{g ?? 'crecimiento aún sin datos'}</span>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{c.hiddenSubscribers ? 'Ocultos' : num(c.subscribers)}</TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <span className="block h-full rounded-full bg-[#3987e5]" style={{ width: `${(c.medianViews / maxMedian) * 100}%` }} />
                        </span>
                        <span className="w-12 text-right tabular-nums">{num(c.medianViews)}</span>
                      </span>
                    </TableCell>
                    <TableCell className={cn('text-right font-medium tabular-nums', c.outlierRate >= 0.4 && 'text-hot')}>{pct(c.outlierRate)}</TableCell>
                    <TableCell className="text-right">{pace(c.medianGapDays)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(c.estMonthlyViews)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{c.lastUploadDaysAgo == null ? '—' : ago(c.lastUploadDaysAgo)}</TableCell>
                    <TableCell className="pr-5">
                      <Button size="icon-sm" variant="ghost" aria-label="Quitar de favoritos" title="Quitar de favoritos" onClick={() => onUnfavorite(c.id)}>
                        <StarIcon on />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Mediana y % de outliers de los vídeos largos (o de los Shorts si el canal solo hace Shorts). «Vistas/mes» es una estimación con los vídeos recientes. El crecimiento solo se conoce desde tu primera visita a cada canal.</p>
    </div>
  );
}

// ---------- Informe de un canal
type ReportTab = 'resumen' | 'outliers' | 'videos' | 'patrones';

export function ChannelReport({
  a,
  rpm,
  setRpm,
  onFavorite,
  refreshing,
  onRefresh,
}: {
  a: ChannelAnalysis;
  rpm: number;
  setRpm: (n: number) => void;
  onFavorite: (f: boolean) => void;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const c = a.channel;
  const k = a.kpis;
  const [tab, setTab] = useState<ReportTab>('resumen');
  const [boardOpen, setBoardOpen] = useState(false);
  const [comp, setComp] = useState<NicheChannel[] | null>(null);
  const [compLoading, setCompLoading] = useState(false);
  const [ai, setAi] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [compBoard, setCompBoard] = useState<{ id: string; title: string } | null>(null);
  useEffect(() => {
    setTab('resumen');
    setAi(null);
  }, [c.id]);

  async function discover() {
    setCompLoading(true);
    try {
      setComp(await api<NicheChannel[]>('/api/channel/discover', { body: { channelId: c.id } }));
    } catch {
    } finally {
      setCompLoading(false);
    }
  }
  async function runAI() {
    setAiLoading(true);
    try {
      const r = await api<{ text: string }>('/api/channel/ai', { body: { channelId: c.id } });
      setAi(r.text);
    } catch {
    } finally {
      setAiLoading(false);
    }
  }

  const main = a.long.count ? a.long : a.shorts;
  const growth = growthText(k.growth);
  const week = a.videos.filter(isNew);
  const kpis: { label: string; value: React.ReactNode; hint: React.ReactNode; hot?: boolean }[] = [
    { label: 'Suscriptores', value: c.hiddenSubscribers ? 'Ocultos' : num(c.subscribers), hint: growth ?? 'crecimiento: vuelve otro día' },
    { label: 'Vistas/mes (est.)', value: num(k.estMonthlyViews), hint: k.growth && k.growth.days >= 3 ? 'según histórico' : 'según vídeos recientes' },
    {
      label: a.long.count && a.shorts.count ? 'Mediana por vídeo largo' : 'Mediana por vídeo',
      value: num(main.medianViews),
      hint: a.long.count && a.shorts.count ? `Shorts: ${num(a.shorts.medianViews)}` : c.subscribers && !c.hiddenSubscribers ? `${decimal(main.medianViews / c.subscribers)} vistas por sub` : `${numFull(main.count)} vídeos`,
    },
    { label: 'Outliers', value: `${a.outliers.length} de ${numFull(a.sampleSize)}`, hint: `${pct(a.sampleSize ? a.outliers.length / a.sampleSize : 0)} de sus vídeos`, hot: a.outliers.length > 0 },
    { label: 'Ritmo', value: pace(k.medianGapDays), hint: k.lastUploadDaysAgo == null ? 'sin vídeos' : `último ${ago(k.lastUploadDaysAgo)}` },
    {
      label: 'Ingresos/mes (est.)',
      value: `~${money((k.estMonthlyViews / 1000) * rpm * revenueFactor(a))}`,
      hint: (
        <label className="flex items-center gap-1">
          RPM $
          <input type="number" step="0.5" min="0" value={rpm} onChange={(e) => setRpm(+e.target.value)} className="w-12 rounded border bg-transparent px-1 tabular-nums" />
        </label>
      ),
    },
  ];

  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        <ChannelAvatar src={c.thumbnail} name={c.title} px={64} className="size-16" />
        <div className="min-w-0 flex-[1_1_320px]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
            {k.ageDays < 365 && <span className="rounded-full bg-[#199e70]/15 px-2 text-xs font-medium text-good">Canal nuevo</span>}
          </div>
          <div className="flex flex-wrap gap-x-1.5 text-sm text-muted-foreground">
            <ExtLink href={ytChannel(c.id)}>{c.handle ?? c.id}</ExtLink>
            {c.country && <span>· {c.country}</span>}
            <span>· creado {date(c.publishedAt)}</span>
            {c.topics.length > 0 && <span>· {c.topics.slice(0, 3).join(', ')}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" aria-pressed={!!a.favorite} onClick={() => onFavorite(!a.favorite)} className={cn(a.favorite && 'border-[#c98500]/40 bg-[#c98500]/10 hover:bg-[#c98500]/15 dark:border-[#c98500]/50 dark:bg-[#c98500]/15')}>
            <StarIcon on={!!a.favorite} /> {a.favorite ? 'En favoritos' : 'Añadir a favoritos'}
          </Button>
          <Button variant="outline" onClick={() => setBoardOpen(true)}>
            <SquarePlus className="size-4" /> Añadir a panel
          </Button>
          <Button variant="outline" onClick={discover} disabled={compLoading} title="Busca canales parecidos (≈100 unidades)">
            {compLoading ? <Loader2 className="size-4 animate-spin" /> : <Users className="size-4" />} Competidores
          </Button>
          <Button onClick={runAI} disabled={aiLoading} className="bg-[#d95926] text-white hover:bg-[#c24e20]">
            {aiLoading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Análisis IA
          </Button>
        </div>
      </header>

      <SyncLine a={a} refreshing={refreshing} onRefresh={onRefresh} />

      <section aria-label="Cifras clave" className="grid grid-cols-2 overflow-hidden rounded-2xl border bg-card sm:grid-cols-3 xl:grid-cols-6">
        {kpis.map((x) => (
          <div key={x.label} className="-mr-px -mb-px border-r border-b px-4 py-3.5">
            <div className="text-xs text-muted-foreground">{x.label}</div>
            <div className="text-xl font-semibold tracking-tight tabular-nums">{x.value}</div>
            <div className={cn('text-xs', x.hot ? 'text-hot' : 'text-muted-foreground')}>{x.hint}</div>
          </div>
        ))}
      </section>

      {ai && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-hot" /> Análisis IA
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Markdown>{ai}</Markdown>
          </CardContent>
        </Card>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as ReportTab)}>
        <div className="border-b">
          <TabsList variant="line" className="-mb-px">
            <TabsTrigger value="resumen">Resumen</TabsTrigger>
            <TabsTrigger value="outliers">
              Outliers <span className="text-xs text-muted-foreground tabular-nums">{a.outliers.length}</span>
            </TabsTrigger>
            <TabsTrigger value="videos">
              Vídeos <span className="text-xs text-muted-foreground tabular-nums">{numFull(a.videos.length)}</span>
            </TabsTrigger>
            <TabsTrigger value="patrones">Patrones</TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {tab === 'resumen' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-stretch gap-5">
            <ViewsChart videos={a.videos} />
            <WhatWorks a={a} onMore={() => setTab('patrones')} />
          </div>
          {week.length > 0 && (
            <section aria-label="Últimos 7 días" className="space-y-3">
              <div className="flex flex-wrap items-baseline gap-x-2.5">
                <h2 className="font-semibold">Últimos 7 días</h2>
                <span className="text-xs text-muted-foreground">
                  {week.length} {week.length === 1 ? 'vídeo' : 'vídeos'} · el × compara con lo normal en el canal ({num(main.medianViews)} vistas); aún pueden subir
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {week.slice(0, 10).map((v) => (
                  <OutlierCard key={v.id} v={v} ratio={v.score} meta={`${num(v.views)} vistas · ${ago(v.publishedAt)}`} />
                ))}
              </div>
            </section>
          )}
          {a.outliers.length > 0 && (
            <section aria-label="Mejores outliers" className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-semibold">Mejores outliers</h2>
                {a.outliers.length > 4 && (
                  <button type="button" onClick={() => setTab('outliers')} className="text-sm text-info hover:underline">
                    Ver los {a.outliers.length}
                  </button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[...a.outliers]
                  .sort((x, y) => y.score - x.score)
                  .slice(0, 4)
                  .map((v) => (
                    <OutlierCard key={v.id} v={v} ratio={v.score} meta={`${num(v.views)} vistas · ${ago(v.publishedAt)} · lo normal ${num(v.baseline)}`} />
                  ))}
              </div>
            </section>
          )}
        </div>
      )}
      {tab === 'outliers' && <OutliersGrid videos={a.outliers} />}
      {tab === 'videos' && <VideoBrowser videos={a.videos} />}
      {tab === 'patrones' && <Patterns a={a} />}

      <AddToBoardDialog open={boardOpen} onOpenChange={setBoardOpen} channelId={c.id} title={c.title} />
      {compBoard && <AddToBoardDialog open channelId={compBoard.id} title={compBoard.title} onOpenChange={(o) => !o && setCompBoard(null)} />}
      <Sheet open={comp !== null} onOpenChange={(o) => !o && setComp(null)}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Posibles competidores de {c.title}</SheetTitle>
            <SheetDescription>Canales que aparecen al buscar las palabras clave que mejor le funcionan.</SheetDescription>
          </SheetHeader>
          <div className="space-y-2 px-4 pb-6">
            {comp?.map((x) => (
              <div key={x.id} className="flex items-center gap-3 rounded-lg border p-2.5">
                <ChannelAvatar src={x.thumbnail} name={x.title} px={40} className="size-10" />
                <div className="min-w-0 flex-1">
                  <a href={`/channel?q=${x.id}`} className="block truncate text-sm font-medium hover:underline">
                    {x.title}
                  </a>
                  <div className="text-xs text-muted-foreground">
                    {num(x.subscribers)} subs · {num(x.videoCount)} vídeos · {x.appearances} apariciones
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setCompBoard({ id: x.id, title: x.title })}>
                  <SquarePlus className="size-3.5" /> Panel
                </Button>
              </div>
            ))}
            {comp?.length === 0 && <p className="text-sm text-muted-foreground">No se han encontrado competidores claros.</p>}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function SyncLine({ a, refreshing, onRefresh }: { a: ChannelAnalysis; refreshing: boolean; onRefresh: () => void }) {
  const s = a.sync;
  const pctLoaded = s.total ? Math.min(100, (s.loaded / s.total) * 100) : 100;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span className={cn('size-1.5 rounded-full', s.backfilling ? 'bg-[#c98500]' : s.backfillDone ? 'bg-[#199e70]' : 'bg-[#c98500]')} />
      <span>
        {numFull(s.loaded)} vídeos guardados{s.backfillDone ? ' (todo el historial)' : ` de ${numFull(s.total)}`} · {s.fromDb ? 'desde tu base de datos · 0 unidades' : `sincronizado ahora · ${s.quotaUsed} unidades`}
        {s.checkedAt && ` · comprobado ${agoShort(s.checkedAt)}`}
      </span>
      {s.backfilling ? (
        <span className="flex items-center gap-2">
          <Loader2 className="size-3 animate-spin" /> descargando el historial…
          <Progress value={pctLoaded} className="h-1 w-24" />
        </span>
      ) : !s.backfillDone ? (
        <span className="text-warn">historial incompleto (se reanuda al volver)</span>
      ) : null}
      <button type="button" onClick={onRefresh} disabled={refreshing} className="inline-flex items-center gap-1 text-info hover:underline disabled:opacity-60">
        {refreshing && <Loader2 className="size-3 animate-spin" />} Buscar vídeos nuevos
      </button>
    </div>
  );
}

/** «hace 5 min», «hace 3 h» o lo de siempre para fechas más viejas. */
function agoShort(iso: string) {
  const min = (Date.now() - +new Date(iso)) / 60_000;
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${Math.floor(min)} min`;
  if (min < 24 * 60) return `hace ${Math.floor(min / 60)} h`;
  return ago(iso);
}

const WEEKDAYS: Record<string, string> = { Lun: 'Lunes', Mar: 'Martes', Mié: 'Miércoles', Jue: 'Jueves', Vie: 'Viernes', Sáb: 'Sábado', Dom: 'Domingo' };
const TITLE_TRAITS: [keyof TitleStats, string][] = [
  ['withQuestion', 'son preguntas'],
  ['withNumber', 'llevan números'],
  ['withCaps', 'llevan MAYÚSCULAS'],
  ['withEmoji', 'llevan emoji'],
  ['withBrackets', 'llevan [ ] ( ) |'],
];

/** Lo que mejor le funciona al canal, en una lista corta (solo con muestras suficientes). */
function WhatWorks({ a, onMore }: { a: ChannelAnalysis; onMore: () => void }) {
  const items: { label: string; value: string; mult: string; n: string; dot: string }[] = [];
  const best = (list: BucketStat[]) => list.filter((b) => b.count >= 3).sort((x, y) => y.medianScore - x.medianScore)[0];
  const kw = a.keywords.filter((x) => x.count >= 2).sort((x, y) => y.medianScore - x.medianScore)[0];
  if (kw) items.push({ label: 'Palabra que más rinde', value: `«${kw.term}»`, mult: mult(kw.medianScore), n: `${kw.count} vídeos`, dot: '#d95926' });
  const day = best(a.byWeekday);
  if (day) items.push({ label: 'Mejor día', value: WEEKDAYS[day.label] ?? day.label, mult: mult(day.medianScore), n: `${day.count} vídeos`, dot: '#3987e5' });
  const hour = best(a.byHour);
  if (hour) items.push({ label: 'Mejor hora (Madrid)', value: hour.label.replace('h', ' h'), mult: mult(hour.medianScore), n: `${hour.count} vídeos`, dot: '#199e70' });
  const dur = [...a.byDuration].sort((x, y) => y.count - x.count)[0];
  if (dur?.count) items.push({ label: 'Duración habitual', value: dur.label.replace('-', '–'), mult: mult(dur.medianScore), n: `${dur.count} vídeos`, dot: '#c98500' });
  // Solo rasgos que los outliers tienen MÁS que el resto (lo que se puede copiar)
  const trait = TITLE_TRAITS.map(([key, text]) => ({ key, text, d: a.titles.outliers[key] - a.titles.all[key] })).sort((x, y) => y.d - x.d)[0];
  if (a.outliers.length >= 3 && trait && trait.d >= 8)
    items.push({ label: 'Títulos de los outliers', value: `${a.titles.outliers[trait.key]} % ${trait.text}`, mult: `vs ${a.titles.all[trait.key]} %`, n: 'en todos', dot: '#9085e9' });
  return (
    <section aria-label="Qué le funciona" className="flex min-w-0 flex-[2_1_300px] flex-col rounded-2xl border bg-card px-5 pt-4 pb-3">
      <h2 className="mb-1 font-semibold">Qué le funciona</h2>
      {items.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">Aún no hay vídeos suficientes para sacar patrones.</p>
      ) : (
        items.map((x) => (
          <div key={x.label} className="flex items-center gap-3 border-t py-2">
            <span className="size-2 shrink-0 rounded-[2px]" style={{ background: x.dot }} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-xs text-muted-foreground">{x.label}</span>
              <span className="truncate text-sm font-medium">{x.value}</span>
            </span>
            <span className="flex shrink-0 flex-col text-right">
              <b className="text-sm font-semibold text-hot tabular-nums">{x.mult}</b>
              <span className="text-xs text-muted-foreground">{x.n}</span>
            </span>
          </div>
        ))
      )}
      <button type="button" onClick={onMore} className="mt-auto self-start pt-1 text-sm text-info hover:underline">
        Ver todos los patrones
      </button>
    </section>
  );
}

function OutliersGrid({ videos }: { videos: ScoredVideo[] }) {
  const hasBoth = videos.some((v) => v.isShort) && videos.some((v) => !v.isShort);
  const [fmt, setFmt] = useState('all');
  const list = [...videos].filter((v) => (fmt === 'all' ? true : fmt === 'long' ? !v.isShort : v.isShort)).sort((x, y) => y.score - x.score);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Vídeos que multiplicaron las vistas habituales del canal: los temas y formatos que el algoritmo premió.</p>
        {hasBoth && (
          <ToggleGroup type="single" variant="outline" size="sm" value={fmt} onValueChange={(v) => v && setFmt(v)}>
            <ToggleGroupItem value="all">Todos</ToggleGroupItem>
            <ToggleGroupItem value="long">Largos</ToggleGroupItem>
            <ToggleGroupItem value="shorts">Shorts</ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>
      {list.length === 0 ? (
        <Empty title="Sin outliers">Ningún vídeo supera ×2 la mediana de sus vecinos.</Empty>
      ) : (
        <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {list.map((v) => (
            <OutlierCard key={v.id} v={v} ratio={v.score} meta={`${num(v.views)} vistas · ${ago(v.publishedAt)} · lo normal ${num(v.baseline)} · ${num(v.viewsPerDay)}/día`} />
          ))}
        </div>
      )}
    </div>
  );
}

function Patterns({ a }: { a: ChannelAnalysis }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <BucketChart title="Por día de la semana" description="Mediana del multiplicador según el día de publicación (hora de Madrid)." data={a.byWeekday} />
        <BucketChart title="Por hora de publicación" description="Hora de Madrid. Solo cuenta con suficiente muestra." data={a.byHour.filter((b) => b.count > 0)} />
        <BucketChart title="Por duración" description="Cuántos vídeos hay en cada rango y cómo rinden frente a lo normal del canal." data={a.byDuration} />
        <TitleCompare all={a.titles.all} outliers={a.titles.outliers} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Palabra clave en títulos</TableHead>
                <TableHead className="text-right">Vídeos</TableHead>
                <TableHead className="text-right">Mediana vistas</TableHead>
                <TableHead className="pr-5 text-right">Rendimiento</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {a.keywords.map((kw) => (
                <TableRow key={kw.term}>
                  <TableCell className="pl-5 font-medium">{kw.term}</TableCell>
                  <TableCell className="text-right tabular-nums">{kw.count}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(kw.medianViews)}</TableCell>
                  <TableCell className="pr-5 text-right">
                    <ScoreBadge score={kw.medianScore} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <Card className="self-start">
          <CardHeader>
            <CardTitle className="text-sm">Tags más usados</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {a.tags.length === 0 && <span className="text-sm text-muted-foreground">El canal no usa tags.</span>}
            {a.tags.map((t) => (
              <Badge key={t.tag} variant="secondary" className="font-normal">
                {t.tag} <span className="ml-1 text-muted-foreground">{t.count}</span>
              </Badge>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Los Shorts pagan ~8% del RPM de un vídeo largo: pondera por el peso de cada formato en las vistas recientes. */
function revenueFactor(a: ChannelAnalysis) {
  const recent = a.videos.filter((v) => v.ageDays <= 90);
  const tot = recent.reduce((s, v) => s + v.views, 0);
  const longShare = tot ? recent.filter((v) => !v.isShort).reduce((s, v) => s + v.views, 0) / tot : a.long.count ? 1 : 0;
  return longShare + (1 - longShare) * 0.08;
}

const viewsConfig = { normal: { label: 'Vídeo', color: 'var(--chart-1)' }, outlier: { label: 'Outlier (≥×2)', color: 'var(--chart-2)' } } satisfies ChartConfig;

function ViewsChart({ videos }: { videos: ScoredVideo[] }) {
  const hasShorts = videos.some((v) => v.isShort);
  const hasLong = videos.some((v) => !v.isShort);
  const [fmt, setFmt] = useState(hasLong ? 'long' : 'shorts');
  const [range, setRange] = useState('150');
  const data = useMemo(
    () =>
      videos
        .filter((v) => (fmt === 'all' ? true : fmt === 'long' ? !v.isShort : v.isShort))
        .slice(0, range === 'all' ? undefined : +range)
        .reverse()
        .map((v) => ({ id: v.id, title: v.title, views: v.views, score: v.score, date: v.publishedAt.slice(0, 10), baseline: v.baseline, isOutlier: v.score >= 2 })),
    [videos, fmt, range],
  );
  return (
    <section aria-label="Vistas por vídeo" className="flex min-w-0 flex-[3_1_520px] flex-col gap-3 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Vistas por vídeo</h2>
          <p className="text-xs text-muted-foreground">
            <span className="mr-1 inline-block size-2 rounded-[2px] bg-[#d95926]" />
            outlier (×2 o más sobre sus vecinos) · del más antiguo al más reciente · clic para abrir el vídeo
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {videos.length > 150 && (
            <ToggleGroup type="single" variant="outline" size="sm" value={range} onValueChange={(v) => v && setRange(v)}>
              <ToggleGroupItem value="150">Últimos 150</ToggleGroupItem>
              <ToggleGroupItem value="500">500</ToggleGroupItem>
              <ToggleGroupItem value="all">Todo</ToggleGroupItem>
            </ToggleGroup>
          )}
          {hasShorts && hasLong && (
            <ToggleGroup type="single" variant="outline" size="sm" value={fmt} onValueChange={(v) => v && setFmt(v)}>
              <ToggleGroupItem value="long">Largos</ToggleGroupItem>
              <ToggleGroupItem value="shorts">Shorts</ToggleGroupItem>
              <ToggleGroupItem value="all">Todos</ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
      </div>
      <div className="flex-1">
        <ChartContainer config={viewsConfig} className="h-[260px] w-full">
          <BarChart data={data} margin={{ left: 0, right: 0, top: 8 }} barCategoryGap={1}>
            <CartesianGrid vertical={false} strokeOpacity={0.35} />
            <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={40} tickFormatter={(d) => new Date(d).toLocaleDateString('es', { month: 'short', year: '2-digit' })} />
            <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v) => num(v)} />
            <ChartTooltip
              cursor={{ fill: 'var(--accent)', opacity: 0.4 }}
              content={({ payload }) => {
                const d = payload?.[0]?.payload;
                if (!d) return null;
                return (
                  <div className="max-w-xs rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
                    <div className="font-medium">{d.title}</div>
                    <div className="mt-1 text-muted-foreground">{date(d.date)}</div>
                    <div className="mt-1 flex gap-2 tabular-nums">
                      <span>{numFull(d.views)} vistas</span>
                      <span className={d.isOutlier ? 'text-hot' : ''}>{mult(d.score)}</span>
                    </div>
                    <div className="text-muted-foreground">Mediana vecinos: {num(d.baseline)}</div>
                  </div>
                );
              }}
            />
            <Bar dataKey="views" radius={[3, 3, 0, 0]} onClick={(d: any) => openVideo(d.id ?? d.payload?.id)} className="cursor-pointer">
              {data.map((d) => (
                <Cell key={d.id} fill={d.isOutlier ? 'var(--color-outlier)' : 'var(--color-normal)'} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
    </section>
  );
}

const isNew = (v: ScoredVideo) => v.ageDays <= 7;

type SortKey = 'publishedAt' | 'views' | 'score' | 'engagement' | 'duration' | 'viewsPerDay';
const PAGE = 48;

/** Todos los vídeos del canal guardados: búsqueda, formato, orden, cuadrícula o tabla y paginación. */
function VideoBrowser({ videos }: { videos: ScoredVideo[] }) {
  const [sort, setSort] = useState<SortKey>('publishedAt');
  const [desc, setDesc] = useState(true);
  const [fmt, setFmt] = useState('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [page, setPage] = useState(0);

  const rows = useMemo(() => {
    const t = query.trim().toLowerCase();
    const r = videos.filter((v) => (fmt === 'all' ? true : fmt === 'long' ? !v.isShort : fmt === 'shorts' ? v.isShort : v.score >= 2) && (!t || v.title.toLowerCase().includes(t)));
    r.sort((a, b) => {
      const x = sort === 'publishedAt' ? +new Date(a.publishedAt) - +new Date(b.publishedAt) : (a[sort] as number) - (b[sort] as number);
      return desc ? -x : x;
    });
    return r;
  }, [videos, sort, desc, fmt, query]);
  useEffect(() => setPage(0), [sort, desc, fmt, query]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
  const counts = { all: videos.length, long: videos.filter((v) => !v.isShort).length, shorts: videos.filter((v) => v.isShort).length, outliers: videos.filter((v) => v.score >= 2).length };

  const H = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => (
    <TableHead className={className}>
      <button
        className={cn('inline-flex items-center gap-1 hover:text-foreground', sort === k && 'text-foreground')}
        onClick={() => {
          if (sort === k) setDesc(!desc);
          else {
            setSort(k);
            setDesc(true);
          }
        }}
      >
        {children}
        <ArrowDownUp className="size-3" />
      </button>
    </TableHead>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-8 pl-8" placeholder="Buscar en los títulos…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" value={fmt} onValueChange={(v) => v && setFmt(v)}>
          <ToggleGroupItem value="all">Todos {counts.all}</ToggleGroupItem>
          <ToggleGroupItem value="long">Largos {counts.long}</ToggleGroupItem>
          <ToggleGroupItem value="shorts">Shorts {counts.shorts}</ToggleGroupItem>
          <ToggleGroupItem value="outliers">Outliers {counts.outliers}</ToggleGroupItem>
        </ToggleGroup>
        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <SelectTrigger size="sm" className="h-8 gap-1.5">
            <span className="text-muted-foreground">Ordenar:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="publishedAt">Fecha</SelectItem>
            <SelectItem value="views">Vistas</SelectItem>
            <SelectItem value="score">Multiplicador outlier</SelectItem>
            <SelectItem value="viewsPerDay">Vistas por día</SelectItem>
            <SelectItem value="engagement">Engagement</SelectItem>
            <SelectItem value="duration">Duración</SelectItem>
          </SelectContent>
        </Select>
        <Button size="icon-sm" variant="outline" title={desc ? 'Descendente' : 'Ascendente'} onClick={() => setDesc(!desc)}>
          <ArrowDownUp className="size-3.5" />
        </Button>
        <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={(v) => v && setView(v as any)} className="ml-auto">
          <ToggleGroupItem value="grid" title="Cuadrícula">
            <LayoutGrid className="size-3.5" />
          </ToggleGroupItem>
          <ToggleGroupItem value="table" title="Tabla">
            <List className="size-3.5" />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {rows.length === 0 ? (
        <Empty title="Ningún vídeo coincide" />
      ) : view === 'grid' ? (
        <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {slice.map((v) => (
            <OutlierCard
              key={v.id}
              v={v}
              ratio={v.score}
              meta={
                <>
                  {isNew(v) && <span className="font-semibold text-info">NUEVO · </span>}
                  {num(v.views)} vistas · {ago(v.publishedAt)} · {num(v.viewsPerDay)}/día · {pct(v.engagement, 1)} eng.
                </>
              }
            />
          ))}
        </div>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vídeo</TableHead>
                <H k="publishedAt">Fecha</H>
                <H k="duration" className="text-right">Duración</H>
                <H k="views" className="text-right">Vistas</H>
                <H k="viewsPerDay" className="text-right">/día</H>
                <H k="score" className="text-right">Outlier</H>
                <H k="engagement" className="text-right">Engagement</H>
              </TableRow>
            </TableHeader>
            <TableBody>
              {slice.map((v) => (
                <TableRow key={v.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => openVideo(v.id)} title="Ver estadísticas del vídeo" className="shrink-0">
                        <img src={v.thumbnail} alt="" className="h-10 w-[72px] rounded object-cover" loading="lazy" />
                      </button>
                      <a href={ytVideo(v.id)} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:underline">
                      <span className="line-clamp-2 max-w-[420px] whitespace-normal text-sm">{v.title}</span>
                      {v.isShort && <span className="rounded bg-[#d55181] px-1 text-[10px] font-semibold text-white">SHORT</span>}
                      {isNew(v) && <span className="rounded bg-[#3987e5] px-1 text-[10px] font-semibold text-white">NUEVO</span>}
                      </a>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{date(v.publishedAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{duration(v.duration)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(v.views)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(v.viewsPerDay)}</TableCell>
                  <TableCell className="text-right">
                    <ScoreBadge score={v.score} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{pct(v.engagement, 1)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <span className="tabular-nums text-muted-foreground">
            Página {page + 1} de {pages} · {numFull(rows.length)} vídeos
          </span>
          <Button size="sm" variant="outline" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

const bucketConfig = { medianScore: { label: 'Rendimiento', color: 'var(--chart-1)' } } satisfies ChartConfig;
export function BucketChart({ title, description, data }: { title: string; description?: string; data: BucketStat[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <ChartContainer config={bucketConfig} className="h-[220px] w-full">
          <BarChart data={data} margin={{ top: 16 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.35} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} fontSize={11} />
            <YAxis tickLine={false} axisLine={false} width={36} tickFormatter={(v) => `×${v}`} />
            <ChartTooltip
              cursor={{ fill: 'var(--accent)', opacity: 0.4 }}
              content={({ payload }) => {
                const d = payload?.[0]?.payload as BucketStat | undefined;
                if (!d) return null;
                return (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
                    <div className="font-medium">{d.label}</div>
                    <div className="tabular-nums">
                      {d.count} vídeos · mediana {num(d.medianViews)} · {mult(d.medianScore)}
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="medianScore" fill="var(--color-medianScore)" radius={[4, 4, 0, 0]} maxBarSize={44}>
              {data.map((d) => (
                <Cell key={d.label} fill="var(--color-medianScore)" fillOpacity={d.count < 3 ? 0.35 : 1} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
        <div className="mt-2 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
          {data.map((d) => (
            <span key={d.label}>
              {d.label}: {d.count}
            </span>
          ))}
          <span className="ml-auto">Barras atenuadas = menos de 3 vídeos</span>
        </div>
      </CardContent>
    </Card>
  );
}

export function TitleCompare({ all, outliers, labels = ['Outliers', 'Todos'] }: { all: TitleStats; outliers: TitleStats; labels?: [string, string] }) {
  const rows: [string, keyof TitleStats, string][] = [
    ['Longitud media', 'avgLength', ' car.'],
    ['Con números', 'withNumber', '%'],
    ['Con pregunta', 'withQuestion', '%'],
    ['Con MAYÚSCULAS', 'withCaps', '%'],
    ['Con emoji', 'withEmoji', '%'],
    ['Con [ ] ( ) |', 'withBrackets', '%'],
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Patrones de título</CardTitle>
        <CardDescription>Cómo se diferencian los títulos de los outliers.</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead className="text-right">{labels[0]}</TableHead>
              <TableHead className="text-right">{labels[1]}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([l, key, unit]) => {
              const d = outliers[key] - all[key];
              return (
                <TableRow key={key}>
                  <TableCell>{l}</TableCell>
                  <TableCell className={cn('text-right tabular-nums', Math.abs(d) >= 8 && 'font-semibold text-hot')}>
                    {outliers[key]}
                    {unit}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {all[key]}
                    {unit}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
