import { useEffect, useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Eye, FolderKanban, KeyRound, MonitorPlay, TrendingUp, Users } from 'lucide-react';
import type { HomeChannel, HomeSummary } from '@/lib/types';
import { ago, mult, num } from '@/lib/format';
import { openVideo } from '@/lib/video';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { ChannelAvatar } from '@/components/app/shared';

const PERIODS = [7, 28, 90];
const short = (iso: string) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' });

export default function Dashboard() {
  const [days, setDays] = useState(28);
  const [data, setData] = useState<HomeSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(true);

  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((s) => setHasKey(!!s.hasYoutubeKey))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    setError(null);
    fetch(`/api/home?days=${days}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (d.error) setError(d.error);
        else {
          setData(d);
          if (d.quotaUsed) window.dispatchEvent(new Event('quota:refresh'));
        }
      })
      .catch(() => alive && setError('No se ha podido cargar el resumen.'));
    return () => {
      alive = false;
    };
  }, [days]);

  const loading = !data || data.days !== days;
  const channels = data?.channels ?? [];

  return (
    <div data-tour="home" className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {data ? `${short(data.from)} – ${short(data.to)} · ${channels.length} ${channels.length === 1 ? 'canal' : 'canales'}` : ' '}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Tus canales</h1>
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" value={String(days)} onValueChange={(v) => v && setDays(Number(v))} aria-label="Periodo">
          {PERIODS.map((p) => (
            <ToggleGroupItem key={p} value={String(p)} className="px-3">
              {p} días
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </header>

      {!hasKey && (
        <Card className="border-warn/40">
          <CardContent className="flex items-center gap-3 text-sm">
            <KeyRound className="size-5 text-warn" />
            <div className="flex-1">
              Falta la clave de <b>YouTube Data API v3</b>. Añádela en Ajustes para poder actualizar tus canales.
            </div>
            <Button size="sm" asChild>
              <a href="/settings">Ir a Ajustes</a>
            </Button>
          </CardContent>
        </Card>
      )}

      {error && <p className="text-sm text-bad">{error}</p>}

      {!loading && channels.length === 0 ? (
        <NoChannels />
      ) : (
        <>
          <section aria-label="Totales" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi color="#3987e5" icon={<Eye className="size-[18px]" />} value={data && !loading ? num(data.totals.periodViews) : null} label="vistas de vídeos nuevos" />
            <Kpi color="#199e70" icon={<MonitorPlay className="size-[18px]" />} value={data && !loading ? num(data.totals.periodVideos) : null} label="vídeos publicados" />
            <Kpi color="#9085e9" icon={<Users className="size-[18px]" />} value={data && !loading ? num(data.totals.subscribers) : null} label={channels.length > 1 ? 'suscriptores en total' : 'suscriptores'} />
            <Kpi color="#d95926" icon={<TrendingUp className="size-[18px]" />} value={data && !loading ? num(data.totals.outliers) : null} label="outliers (×2 o más)" />
          </section>

          <section aria-label="Canales" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {loading
              ? [0, 1, 2].slice(0, Math.max(1, channels.length || 2)).map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)
              : channels.map((c) => <ChannelCard key={c.id} c={c} days={days} />)}
          </section>

          {!loading && data && <WeeklyChart data={data} />}

          <p className="text-xs text-muted-foreground">
            Las vistas son las acumuladas hasta hoy por los vídeos publicados en el periodo: la API pública de YouTube no da las vistas diarias del canal. Los
            suscriptores ganados se miden desde la primera vez que la app guardó el canal dentro del periodo.
          </p>
        </>
      )}
    </div>
  );
}

function Kpi({ color, icon, value, label }: { color: string; icon: ReactNode; value: string | null; label: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      <span className="flex size-9 items-center justify-center rounded-[10px]" style={{ background: `${color}26`, color }}>
        {icon}
      </span>
      <div>
        {value == null ? <Skeleton className="mb-1 h-8 w-20" /> : <div className="text-[26px] leading-tight font-semibold tracking-tight tabular-nums">{value}</div>}
        <div className="text-xs text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

function ChannelCard({ c, days }: { c: HomeChannel; days: number }) {
  const max = Math.max(1, ...c.spark.map((s) => s.views));
  return (
    <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex items-center gap-3">
        <span className="rounded-full p-[3px]" style={{ background: `${c.color}40` }}>
          <ChannelAvatar src={c.thumbnail} name={c.title} px={44} className="size-11" />
        </span>
        <div className="min-w-0 flex-1">
          <a href={`/channel?q=${c.id}`} className="block truncate font-semibold hover:underline">
            {c.title}
          </a>
          <div className="text-xs text-muted-foreground">
            {num(c.subscribers)} suscriptores
            {c.subsGained != null && c.growthSince && (
              <>
                {' · '}
                <span className={c.subsGained > 0 ? 'text-good' : c.subsGained < 0 ? 'text-bad' : ''}>
                  {c.subsGained > 0 ? '+' : ''}
                  {num(c.subsGained)} desde el {short(c.growthSince)}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {c.periodVideos > 0 ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            <MiniStat value={num(c.periodViews)} label="vistas nuevas" />
            <MiniStat value={num(c.periodVideos)} label={c.periodVideos === 1 ? 'vídeo' : 'vídeos'} />
            <MiniStat value={num(c.medianViews)} label="mediana" />
          </div>
          <div className="flex h-12 items-end gap-1" aria-hidden>
            {c.spark.map((s) => (
              <span key={s.id} className="flex-1 rounded-t-[3px]" style={{ height: `${Math.max(6, (s.views / max) * 100)}%`, background: s.outlier ? '#d95926' : c.color }} />
            ))}
          </div>
          {c.best && (
            <button type="button" onClick={() => openVideo(c.best!.id)} className="-mx-2 flex flex-col gap-0.5 rounded-lg border-t px-2 pt-3.5 text-left hover:bg-accent/50">
              <span className="text-xs text-muted-foreground">
                Mejor vídeo · {num(c.best.views)} vistas
                {c.best.score >= 1.5 && <span className="text-hot"> · {mult(c.best.score)} su media</span>}
              </span>
              <span className="line-clamp-2 text-[13px] leading-snug">{c.best.title}</span>
            </button>
          )}
        </>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-1 rounded-xl bg-muted/60 p-4">
          <span className="font-medium">Sin vídeos en {days} días</span>
          <span className="text-[13px] text-muted-foreground">
            {c.lastUploadAt ? `El último se publicó ${ago(c.lastUploadAt)}. ` : ''}
            {num(c.views)} vistas totales en {num(c.videoCount)} vídeos.
          </span>
        </div>
      )}
    </div>
  );
}

function MiniStat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="text-lg leading-tight font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function WeeklyChart({ data }: { data: HomeSummary }) {
  const active = data.channels.filter((c) => c.periodVideos > 0);
  if (!active.length) return null;
  const config: ChartConfig = Object.fromEntries(active.map((c) => [c.id, { label: c.title, color: c.color }]));
  return (
    <section aria-label="Vistas por semana" className="rounded-2xl border bg-card p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium">Vistas de los vídeos nuevos, por {data.days === 7 ? 'día' : 'semana'} de publicación</h2>
        {active.length > 1 && (
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            {active.map((c) => (
              <span key={c.id} className="flex items-center gap-1.5">
                <span className="size-2 rounded-[2px]" style={{ background: c.color }} />
                {c.title}
              </span>
            ))}
          </div>
        )}
      </div>
      <ChartContainer config={config} className="h-56 w-full">
        <BarChart data={data.buckets} margin={{ left: 0, right: 0, top: 4 }}>
          <CartesianGrid vertical={false} strokeOpacity={0.35} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval={data.days === 90 ? 1 : 0} />
          <YAxis tickFormatter={(x) => num(x)} tickLine={false} axisLine={false} width={44} />
          <ChartTooltip cursor={{ fillOpacity: 0.08 }} content={<ChartTooltipContent />} />
          {active.map((c, i) => (
            <Bar key={c.id} dataKey={c.id} stackId="v" fill={`var(--color-${c.id})`} radius={i === active.length - 1 ? [5, 5, 0, 0] : 0} maxBarSize={90} />
          ))}
        </BarChart>
      </ChartContainer>
    </section>
  );
}

function NoChannels() {
  return (
    <div className={cn('flex flex-col items-center gap-3 rounded-2xl border border-dashed p-12 text-center')}>
      <FolderKanban className="size-8 text-muted-foreground" />
      <div className="text-lg font-semibold">Vincula tu canal a un proyecto</div>
      <p className="max-w-md text-sm text-muted-foreground">
        El inicio te resume cómo van tus canales: vistas de los vídeos nuevos, suscriptores ganados y outliers. Crea un proyecto y elige tu canal de YouTube.
      </p>
      <Button asChild>
        <a href="/projects">Ir a Proyectos</a>
      </Button>
    </div>
  );
}
