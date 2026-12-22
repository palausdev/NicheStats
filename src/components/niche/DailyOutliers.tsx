import { useEffect, useRef, useState } from 'react';
import { Flame, Loader2, RefreshCw, Settings2 } from 'lucide-react';
import { api } from '@/lib/api';
import { LANGUAGES, isLang, langLabel } from '@/lib/languages';
import { NICHE_CATEGORIES } from '@/lib/niches';
import { ago, num, ytVideo } from '@/lib/format';
import { openVideo } from '@/lib/video';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Empty, Hint } from '@/components/app/shared';
import OutlierCard from './OutlierCard';

export interface FeedItem {
  video: { id: string; title: string; thumbnail: string; publishedAt: string; duration: number; views: number; channelId: string; channelTitle: string; isShort: boolean };
  channel: { id: string; title: string; thumbnail: string; subscribers: number; videoCount: number; ageDays: number; reason: string };
  category: string;
  ratio: number;
  viewsPerDay: number;
  ageHours: number;
  isNewChannel: boolean;
}
export interface Feed {
  day: string;
  generatedAt: string;
  quotaUsed: number;
  categories: string[];
  nuevos: FeedItem[];
  grandes: FeedItem[];
  porCategoria: Record<string, FeedItem[]>;
  descartados: { medio: number; presentador: number; otro: number };
  sinClasificar?: boolean;
}
export interface DiscoverState {
  lang: string;
  /** Idioma que se genera solo cada día. */
  autoLang: string;
  /** Idiomas que ya tienen el feed de hoy. */
  langsToday: string[];
  today: boolean;
  feed: Feed | null;
  job: { status: 'running' | 'done' | 'error'; step: string; progress: number; error?: string } | null;
  categories: string[];
  auto: boolean;
}

/** «Outliers del día»: vídeos largos de canales faceless que están explotando, por categoría. */
export default function DailyOutliers({ onState }: { onState?: (s: DiscoverState) => void }) {
  const [s, setS] = useState<DiscoverState | null>(null);
  const [cat, setCat] = useState('todas');
  const [more, setMore] = useState(false);
  const started = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const [loading, setLoading] = useState(false);
  // Idioma que se está viendo (sin valor: el automático). Es un ref para descartar respuestas de un idioma que ya no se mira
  const wanted = useRef<string | undefined>(undefined);

  async function load() {
    const lang = wanted.current;
    clearTimeout(timer.current);
    const r = await api<DiscoverState>(`/api/discover${lang ? `?lang=${lang}` : ''}`, { silent: true });
    if (lang !== wanted.current) return;
    setS(r);
    setLoading(false);
    // La portada del Niche Finder enseña siempre el idioma automático
    if (r.lang === r.autoLang) onState?.(r);
    // Al entrar: si no hay feed de hoy y está activado el automático, se genera. Los demás idiomas solo se generan
    // cuando el usuario lo pide, porque cada uno gasta cuota
    if (r.lang === r.autoLang && !r.today && !r.job && r.auto && !started.current) {
      started.current = true;
      await api('/api/discover', { body: {} });
      return load();
    }
    if (r.job?.status === 'running') {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => load().catch(() => {}), 2000);
    }
  }
  useEffect(() => {
    const l = new URLSearchParams(location.search).get('lang');
    if (isLang(l)) wanted.current = l;
    load().catch(() => {});
    return () => clearTimeout(timer.current);
  }, []);

  function changeLang(lang: string) {
    wanted.current = lang;
    window.history.replaceState(null, '', `?tab=outliers&lang=${lang}`);
    setCat('todas');
    setMore(false);
    setLoading(true);
    load().catch(() => setLoading(false));
  }
  async function regenerate() {
    await api('/api/discover', { body: { lang: s?.lang, force: true } });
    load().catch(() => {});
  }
  async function saveAutoLang(autoLang: string) {
    setS((x) => (x ? { ...x, autoLang } : x));
    await api('/api/discover', { body: { autoLang, start: false } });
  }
  async function saveCategories(categories: string[]) {
    setS((x) => (x ? { ...x, categories } : x));
    await api('/api/discover', { body: { categories, start: false } });
  }
  async function toggleAuto(auto: boolean) {
    setS((x) => (x ? { ...x, auto } : x));
    await api('/api/discover', { body: { auto, start: false } });
  }

  if (!s) return null;
  const running = s.job?.status === 'running';
  const feed = s.feed;
  const cost = s.categories.length * 2 * 100 + 20;
  const descartados = feed ? feed.descartados.medio + feed.descartados.presentador + feed.descartados.otro : 0;
  const total = feed ? feed.nuevos.length + feed.grandes.length : 0;
  const chips = feed ? [{ key: 'todas', label: 'Destacados', n: total }, ...feed.categories.map((k) => ({ key: k, label: NICHE_CATEGORIES.find((c) => c.key === k)?.label ?? k, n: feed.porCategoria[k]?.length ?? 0 }))] : [];
  const nuevos = feed?.nuevos ?? [];

  return (
    <section className={cn('space-y-5 transition-opacity', loading && 'opacity-50')} aria-busy={loading}>
      <ToggleGroup type="single" variant="outline" size="sm" value={wanted.current ?? s.lang} onValueChange={(v) => v && changeLang(v)} aria-label="Idioma de los outliers" className="flex-wrap">
        {LANGUAGES.map((l) => {
          const ready = s.langsToday.includes(l.code);
          return (
            <ToggleGroupItem key={l.code} value={l.code} className="gap-1.5 px-3" title={ready ? 'Con los outliers de hoy' : `Sin generar hoy (≈${cost} unidades)`}>
              {l.label}
              {ready && <span className="size-1.5 rounded-full bg-good" aria-label="listo hoy" />}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Categoría" className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={cat === c.key}
              onClick={() => {
                setCat(c.key);
                setMore(false);
              }}
              className={cn('flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors', cat === c.key ? 'border-foreground bg-foreground text-background' : 'bg-card hover:border-foreground/40')}
            >
              {c.label} <span className="opacity-70">{c.n}</span>
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-muted-foreground">
          {feed && (s.today ? `Actualizado ${ago(feed.generatedAt)}` : `Del ${new Date(feed.day + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' })}`)}
          {descartados > 0 && (
            <Hint content={feed!.sinClasificar ? 'Sin IA solo se quitan los medios evidentes: puede haber canales con presentador. Conecta tu plan de Claude en Ajustes y vuelve a generarlo para ver solo canales faceless.' : `Solo se muestran canales faceless. Se han quitado ${feed!.descartados.presentador} con presentador, ${feed!.descartados.medio} medios o cadenas y ${feed!.descartados.otro} de otro tipo (música, deportes…).`}>
              <span className="cursor-help underline decoration-dotted"> · {descartados} descartados</span>
            </Hint>
          )}
        </span>
        <Popover>
          <PopoverTrigger asChild>
            <Button size="sm" variant="outline">
              <Settings2 className="size-4" /> Categorías
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 space-y-3">
            <div className="text-sm font-medium">Categorías del feed</div>
            <div className="flex flex-wrap gap-1.5">
              {NICHE_CATEGORIES.map((c) => {
                const on = s.categories.includes(c.key);
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => saveCategories(on ? s.categories.filter((k) => k !== c.key) : [...s.categories, c.key])}
                    className={cn('rounded-full border px-2.5 py-1 text-xs', on ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 border-t pt-3">
              <Label htmlFor="feed-auto" className="text-xs font-normal text-muted-foreground">
                Generarlo solo cada día (≈{cost} unidades)
              </Label>
              <Switch id="feed-auto" checked={s.auto} onCheckedChange={toggleAuto} />
            </div>
            {s.auto && (
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="feed-auto-lang" className="text-xs font-normal text-muted-foreground">
                  En este idioma
                </Label>
                <Select value={s.autoLang} onValueChange={saveAutoLang}>
                  <SelectTrigger id="feed-auto-lang" size="sm" className="h-8 min-w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LANGUAGES.map((l) => (
                      <SelectItem key={l.code} value={l.code}>
                        {l.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">Los cambios se aplican la próxima vez que se genere. Pulsa «Actualizar» para hacerlo ya.</p>
          </PopoverContent>
        </Popover>
        <Button size="sm" variant="outline" onClick={regenerate} disabled={running} title={`Vuelve a buscar (≈${cost} unidades)`}>
          {running ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Actualizar
        </Button>
      </div>

      {running && (
        <div className="rounded-2xl border bg-card p-4">
          <div className="mb-1.5 flex items-center gap-2 text-sm">
            <Loader2 className="size-3.5 animate-spin" /> {s.job!.step}…
          </div>
          <Progress value={s.job!.progress * 100} className="h-1.5" />
          <p className="mt-1.5 text-xs text-muted-foreground">Gasta ≈{cost} unidades. Si has conectado tu plan de Claude, clasifica cada canal una sola vez y lo recuerda.</p>
        </div>
      )}
      {s.job?.status === 'error' && <p className="text-sm text-bad">No se pudo generar: {s.job.error}</p>}

      {!feed ? (
        !running && (
          <Empty icon={<Flame className="size-8" />} title={`Aún no hay outliers en ${langLabel(s.lang).toLowerCase()}`}>
            <p>Buscarlos gasta ≈{cost} de las 10.000 unidades diarias de YouTube. Después puedes volver a verlos gratis.</p>
            <Button size="sm" className="mt-3" onClick={regenerate}>
              Buscar outliers en {langLabel(s.lang).toLowerCase()}
            </Button>
          </Empty>
        )
      ) : cat === 'todas' ? (
        <>
          <div className="space-y-3.5">
            <div>
              <h2 className="font-semibold">Canales nuevos que están explotando</h2>
              <p className="text-sm text-muted-foreground">Faceless, de menos de un año, con un vídeo largo de los últimos 3 días que multiplica sus suscriptores.</p>
            </div>
            <Grid items={more ? nuevos : nuevos.slice(0, 8)} />
            {nuevos.length > 8 && (
              <button type="button" onClick={() => setMore(!more)} className="text-sm text-info hover:underline">
                {more ? 'Ver menos' : `Ver ${nuevos.length - 8} más`}
              </button>
            )}
          </div>
          {feed.grandes.length > 0 && (
            <div className="rounded-2xl border bg-card px-5 py-4">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <h2 className="font-semibold">Canales consolidados con vídeos fuertes</h2>
                <span className="text-xs text-muted-foreground">Más de 100K suscriptores · por vistas al día</span>
              </div>
              {feed.grandes.map((x) => (
                <div key={x.video.id} className="flex items-center gap-3 border-t py-2">
                  <button type="button" onClick={() => openVideo(x.video.id)} className="shrink-0" title="Ver estadísticas del vídeo">
                    <img src={x.video.thumbnail} alt="" loading="lazy" className="aspect-video w-[72px] rounded-md bg-muted object-cover" />
                  </button>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <a href={ytVideo(x.video.id)} target="_blank" rel="noreferrer" className="truncate font-medium hover:underline">
                      {x.video.title}
                    </a>
                    <span className="truncate text-xs text-muted-foreground">
                      <a href={`/channel?q=${x.channel.id}`} className="hover:underline">
                        {x.channel.title}
                      </a>{' '}
                      · {num(x.channel.subscribers)} subs · {hoursAgo(x.ageHours)}
                    </span>
                  </div>
                  <span className="shrink-0 text-right text-[13px] tabular-nums">
                    {num(x.video.views)} <span className="text-muted-foreground">vistas</span>
                    <span className="block text-xs text-muted-foreground">{num(x.viewsPerDay)}/día</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <Grid items={feed.porCategoria[cat] ?? []} />
      )}
    </section>
  );
}

function Grid({ items }: { items: FeedItem[] }) {
  if (items.length === 0) return <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Hoy no hay vídeos que cumplan esto.</p>;
  return (
    <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((x) => (
        <OutlierCard
          key={x.video.id}
          v={x.video}
          ratio={x.ratio}
          meta={
            <>
              <a href={`/channel?q=${x.channel.id}`} className="hover:underline" title={x.channel.reason}>
                {x.channel.title}
              </a>{' '}
              · {num(x.channel.subscribers)} subs{x.isNewChannel && <span className="text-good"> · canal de {channelAge(x.channel.ageDays)}</span>}
              <br />
              {num(x.video.views)} vistas · {hoursAgo(x.ageHours)}
            </>
          }
        />
      ))}
    </div>
  );
}

const hoursAgo = (h: number) => (h < 24 ? `hace ${Math.max(1, Math.round(h))} h` : h < 48 ? 'hace 1 día' : `hace ${Math.round(h / 24)} días`);

function channelAge(days: number) {
  if (days < 30) return `${Math.max(1, Math.round(days))} ${Math.round(days) === 1 ? 'día' : 'días'}`;
  const m = Math.round(days / 30);
  return m === 1 ? '1 mes' : `${m} meses`;
}
