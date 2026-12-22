import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { CalendarClock, Copy, Download, ExternalLink, FolderKanban, History, Image as ImageIcon, LineChart, Loader2, MessageSquare, Sparkles, ThumbsUp, Type } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { ContentItem } from '@/lib/types';
import { ago, date, duration, mult, num, numFull, pct, ytVideo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import { ChannelAvatar, Loading, ScoreBadge } from '@/components/app/shared';

export { openVideo } from '@/lib/video';

const CATEGORIES: Record<string, string> = {
  '1': 'Cine y animación', '2': 'Motor', '10': 'Música', '15': 'Mascotas', '17': 'Deportes', '19': 'Viajes', '20': 'Videojuegos', '22': 'Gente y blogs',
  '23': 'Humor', '24': 'Entretenimiento', '25': 'Noticias y política', '26': 'Estilo y consejos', '27': 'Educación', '28': 'Ciencia y tecnología', '29': 'ONG',
};

interface Detail {
  video: { id: string; title: string; description: string; publishedAt: string; thumbnail: string; duration: number; views: number; likes: number; comments: number; tags: string[]; language?: string; isShort: boolean; channelId: string; channelTitle: string };
  extra: { definition?: string; caption?: boolean; licensed?: boolean; madeForKids?: boolean; categoryId?: string; topics: string[]; maxres: boolean };
  channel?: { id: string; title: string; thumbnail: string; handle?: string; subscribers: number };
  metrics: { ageDays: number; viewsPerDay: number; engagement: number; likeRate: number; commentRate: number; score?: number; baseline?: number; viewsPerSub?: number; rank?: number; channelVideos?: number; channelMedian?: number };
  history: { at: string; views: number }[];
  daily: { date: string; gained: number }[];
  changes: { id: string; at: string; field: string; oldValue: string | null; newValue: string | null }[];
  tracking: { since: string; thumbFile?: string };
  similar: { id: string; title: string; thumbnail: string; views: number; score: number; publishedAt: string; isShort: boolean; duration: number }[];
}

interface Comment {
  id: string;
  author: string;
  authorAvatar: string;
  text: string;
  likes: number;
  replies: number;
  publishedAt: string;
  updated: boolean;
}

export default function VideoDetailHost() {
  const [id, setId] = useState<string | null>(null);
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const h = (e: Event) => setId((e as CustomEvent).detail.id);
    window.addEventListener('video:open', h);
    return () => window.removeEventListener('video:open', h);
  }, []);
  useEffect(() => {
    if (!id) return;
    setD(null);
    setError(null);
    api<Detail>(`/api/video/${id}`, { silent: true })
      .then(setD)
      .catch((e) => setError(e.message));
  }, [id]);

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && setId(null)}>
      <SheetContent className="data-[side=right]:w-full overflow-y-auto p-0 data-[side=right]:sm:max-w-4xl">
        <SheetHeader className="sr-only">
          <SheetTitle>Ficha del vídeo</SheetTitle>
          <SheetDescription>Estadísticas, historial y comentarios</SheetDescription>
        </SheetHeader>
        {error ? <div className="p-8 text-sm text-bad">{error}</div> : !d ? <Loading label="Cargando el vídeo…" /> : <VideoDetailView d={d} onOpen={setId} />}
      </SheetContent>
    </Sheet>
  );
}

function VideoDetailView({ d, onOpen }: { d: Detail; onOpen: (id: string) => void }) {
  const v = d.video;
  const m = d.metrics;
  const tracked = (Date.now() - +new Date(d.tracking.since)) / 3600_000;
  return (
    <div>
      {/* Cabecera */}
      <div className="grid gap-5 border-b p-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="relative overflow-hidden rounded-xl bg-muted">
          <img src={`/api/video/${v.id}/thumbnail?inline=1`} alt="" className="aspect-video w-full object-cover" />
          <div className="absolute bottom-2 right-2 flex gap-1">
            {v.isShort && <span className="rounded bg-[#d55181] px-1.5 py-0.5 text-[10px] font-semibold text-white">SHORT</span>}
            <span className="rounded bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums">{duration(v.duration)}</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <h2 className="text-lg font-semibold leading-snug">{v.title}</h2>
          {d.channel && (
            <a href={`/channel?q=${d.channel.id}`} className="flex items-center gap-2 text-sm hover:underline">
              <ChannelAvatar src={d.channel.thumbnail} name={d.channel.title} px={28} className="size-7" />
              <span className="font-medium">{d.channel.title}</span>
              <span className="text-muted-foreground">{num(d.channel.subscribers)} subs</span>
            </a>
          )}
          <div className="text-sm text-muted-foreground">
            Publicado {date(v.publishedAt)} ({ago(v.publishedAt)})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {m.score != null && <ScoreBadge score={m.score} label="Outlier " />}
            {m.rank && m.channelVideos ? (
              <Badge variant="secondary" className="font-normal">
                #{m.rank} de {m.channelVideos} del canal
              </Badge>
            ) : null}
            {d.extra.categoryId && (
              <Badge variant="outline" className="font-normal">
                {CATEGORIES[d.extra.categoryId] ?? `Categoría ${d.extra.categoryId}`}
              </Badge>
            )}
          </div>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button size="sm" asChild>
              <a href={ytVideo(v.id)} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" /> Ver en YouTube
              </a>
            </Button>
            <Button size="sm" variant="secondary" asChild>
              <a href={`/api/video/${v.id}/thumbnail`} download>
                <Download className="size-3.5" /> Miniatura {d.extra.maxres ? '(1280×720)' : ''}
              </a>
            </Button>
            <SaveToProject video={v} />
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-px border-b bg-border sm:grid-cols-4">
        <Kpi label="Vistas" value={numFull(v.views)} hint={`${num(m.viewsPerDay)} al día de media`} />
        <Kpi label="Likes" value={num(v.likes)} hint={`${pct(m.likeRate, 2)} de las vistas`} />
        <Kpi label="Comentarios" value={num(v.comments)} hint={`${pct(m.commentRate, 2)} de las vistas`} />
        <Kpi label="Engagement" value={pct(m.engagement, 1)} hint="(likes + comentarios) / vistas" />
        <Kpi label="Frente a su canal" value={m.score != null ? mult(m.score) : '—'} hint={m.baseline ? `lo normal: ${num(m.baseline)} vistas` : undefined} />
        <Kpi label="Vistas / suscriptores" value={m.viewsPerSub != null ? pct(m.viewsPerSub, 0) : '—'} hint="de sus subs lo ha visto (aprox.)" />
        <Kpi label="Mediana del canal" value={num(m.channelMedian)} hint={v.isShort ? 'en sus Shorts' : 'en sus vídeos largos'} />
        <Kpi label="Edad" value={m.ageDays < 1 ? `${Math.round(m.ageDays * 24)} h` : `${Math.round(m.ageDays)} días`} hint={v.language ? `Idioma: ${v.language}` : undefined} />
      </div>

      <Tabs defaultValue="stats" className="p-5">
        <TabsList>
          <TabsTrigger value="stats">
            <LineChart className="size-3.5" /> Evolución
          </TabsTrigger>
          <TabsTrigger value="changes">
            <History className="size-3.5" /> Cambios ({d.changes.length})
          </TabsTrigger>
          <TabsTrigger value="comments">
            <MessageSquare className="size-3.5" /> Comentarios
          </TabsTrigger>
          <TabsTrigger value="details">Detalles y tags</TabsTrigger>
        </TabsList>

        <TabsContent value="stats" className="mt-4 space-y-5">
          <TrackingNote since={d.tracking.since} hours={tracked} />
          <HistoryCharts history={d.history} daily={d.daily} />
          {d.similar.length > 0 && (
            <div>
              <h4 className="mb-2 text-sm font-semibold">Del mismo canal y tema</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {d.similar.map((s) => (
                  <button key={s.id} onClick={() => onOpen(s.id)} className="flex items-center gap-3 rounded-lg border p-2 text-left hover:bg-accent">
                    <img src={s.thumbnail} alt="" className="h-12 w-20 shrink-0 rounded object-cover" />
                    <div className="min-w-0">
                      <div className="line-clamp-2 text-xs font-medium">{s.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                        {num(s.views)} vistas <ScoreBadge score={s.score} className="text-[10px]" />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="changes" className="mt-4">
          <Changes d={d} />
        </TabsContent>

        <TabsContent value="comments" className="mt-4">
          <Comments videoId={v.id} total={v.comments} />
        </TabsContent>

        <TabsContent value="details" className="mt-4">
          <Details d={d} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="bg-background p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function TrackingNote({ since, hours }: { since: string; hours: number }) {
  return (
    <div className="flex gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
      <CalendarClock className="mt-0.5 size-4 shrink-0" />
      <div>
        {hours < 1 ? (
          <>
            <b className="text-foreground">Seguimiento activado ahora.</b> YouTube no da el historial de un vídeo, así que desde este momento la app guarda sus vistas cada 3 h y detecta cambios de título, descripción, tags y miniatura. Las gráficas y el historial se irán llenando.
          </>
        ) : (
          <>
            En seguimiento desde {date(since)} ({ago(since)}). Se actualiza cada 3 h mientras el servidor esté en marcha.
          </>
        )}
      </div>
    </div>
  );
}

const viewsCfg = { views: { label: 'Vistas', color: 'var(--chart-1)' } } satisfies ChartConfig;
const gainCfg = { gained: { label: 'Vistas ganadas', color: 'var(--chart-3)' } } satisfies ChartConfig;

function HistoryCharts({ history, daily }: { history: Detail['history']; daily: Detail['daily'] }) {
  if (history.length < 2)
    return <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Aún solo hay un dato. Vuelve en unas horas y verás la curva de vistas.</div>;
  const data = history.map((h) => ({ t: +new Date(h.at), views: h.views }));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border p-4">
        <div className="mb-2 text-sm font-semibold">Vistas acumuladas</div>
        <ChartContainer config={viewsCfg} className="h-56 w-full">
          <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.35} />
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={(t) => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' })} tickLine={false} axisLine={false} minTickGap={30} />
            <YAxis tickFormatter={(x) => num(x)} tickLine={false} axisLine={false} width={48} domain={['auto', 'auto']} />
            <ChartTooltip
              content={({ payload }) => {
                const p = payload?.[0]?.payload;
                return p ? (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
                    <div className="text-muted-foreground">{new Date(p.t).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                    <div className="font-medium tabular-nums">{numFull(p.views)} vistas</div>
                  </div>
                ) : null;
              }}
            />
            <Area dataKey="views" type="monotone" stroke="var(--color-views)" fill="var(--color-views)" fillOpacity={0.15} strokeWidth={2} dot={{ r: 3 }} />
          </AreaChart>
        </ChartContainer>
      </div>
      <div className="rounded-xl border p-4">
        <div className="mb-2 text-sm font-semibold">Vistas ganadas por día</div>
        {daily.length === 0 ? (
          <div className="flex h-56 items-center justify-center text-center text-xs text-muted-foreground">Hace falta al menos un día de seguimiento para ver la ganancia diaria.</div>
        ) : (
          <ChartContainer config={gainCfg} className="h-56 w-full">
            <BarChart data={daily} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeOpacity={0.35} />
              <XAxis dataKey="date" tickFormatter={(d) => new Date(d + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' })} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={(x) => num(x)} tickLine={false} axisLine={false} width={48} />
              <ChartTooltip
                content={({ payload }) => {
                  const p = payload?.[0]?.payload;
                  return p ? (
                    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
                      <div className="text-muted-foreground">{date(p.date)}</div>
                      <div className="font-medium tabular-nums">+{numFull(p.gained)} vistas</div>
                    </div>
                  ) : null;
                }}
              />
              <Bar dataKey="gained" fill="var(--color-gained)" radius={[4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ChartContainer>
        )}
      </div>
    </div>
  );
}

function Changes({ d }: { d: Detail }) {
  const v = d.video;
  if (!d.changes.length)
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No se ha detectado ningún cambio desde {date(d.tracking.since)}. Si el creador cambia el título, la descripción, los tags o la miniatura, aparecerá aquí con el antes y el después.
        </div>
        {d.tracking.thumbFile && (
          <div className="text-xs text-muted-foreground">
            Miniatura guardada como referencia el {date(d.tracking.since)}.
          </div>
        )}
      </div>
    );
  const label: Record<string, { t: string; icon: React.ReactNode }> = {
    title: { t: 'Cambió el título', icon: <Type className="size-4" /> },
    thumbnail: { t: 'Cambió la miniatura', icon: <ImageIcon className="size-4" /> },
    description: { t: 'Cambió la descripción', icon: <Type className="size-4" /> },
    tags: { t: 'Cambiaron los tags', icon: <Type className="size-4" /> },
  };
  return (
    <ol className="relative space-y-4 border-l pl-5">
      {d.changes.map((c) => (
        <li key={c.id}>
          <span className="absolute -left-[9px] mt-1 flex size-4 items-center justify-center rounded-full bg-[#c98500]" />
          <div className="flex items-center gap-2 text-sm font-semibold">
            {label[c.field]?.icon} {label[c.field]?.t ?? c.field}
            <span className="text-xs font-normal text-muted-foreground">
              {new Date(c.at).toLocaleString('es', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          {c.field === 'thumbnail' ? (
            <div className="mt-2 grid grid-cols-2 gap-3">
              {[
                ['Antes', c.oldValue],
                ['Después', c.newValue],
              ].map(([l, f]) => (
                <div key={l}>
                  <div className="mb-1 text-[11px] text-muted-foreground">{l}</div>
                  {f ? (
                    <a href={`/api/video/${v.id}/thumbnail?file=${f}`} download title="Descargar">
                      <img src={`/api/video/${v.id}/thumbnail?file=${f}&inline=1`} alt="" className="aspect-video w-full rounded-lg object-cover" />
                    </a>
                  ) : (
                    <div className="aspect-video rounded-lg bg-muted" />
                  )}
                </div>
              ))}
            </div>
          ) : c.field === 'tags' ? (
            <TagDiff before={c.oldValue ?? ''} after={c.newValue ?? ''} />
          ) : (
            <div className="mt-1.5 space-y-1 text-sm">
              <div className="rounded-md bg-[#d03b3b]/10 px-2.5 py-1.5 text-muted-foreground line-through decoration-[#d03b3b]/60">{c.oldValue}</div>
              <div className="rounded-md bg-[#199e70]/10 px-2.5 py-1.5">{c.newValue}</div>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

function TagDiff({ before, after }: { before: string; after: string }) {
  const a = new Set(before.split(', ').filter(Boolean));
  const b = new Set(after.split(', ').filter(Boolean));
  return (
    <div className="mt-1.5 flex flex-wrap gap-1 text-xs">
      {[...b].filter((t) => !a.has(t)).map((t) => (
        <span key={'+' + t} className="rounded bg-[#199e70]/15 px-1.5 py-0.5 text-good">
          + {t}
        </span>
      ))}
      {[...a].filter((t) => !b.has(t)).map((t) => (
        <span key={'-' + t} className="rounded bg-[#d03b3b]/15 px-1.5 py-0.5 text-bad line-through">
          {t}
        </span>
      ))}
    </div>
  );
}

function Comments({ videoId, total }: { videoId: string; total: number }) {
  const [order, setOrder] = useState<'relevance' | 'time'>('relevance');
  const [data, setData] = useState<{ disabled: boolean; comments: Comment[] } | null>(null);
  const [ai, setAi] = useState<any>(null);
  const [aiBusy, setAiBusy] = useState(false);
  useEffect(() => {
    setData(null);
    api<{ disabled: boolean; comments: Comment[] }>(`/api/video/${videoId}/comments?order=${order}`, { silent: true })
      .then(setData)
      .catch(() => setData({ disabled: true, comments: [] }));
  }, [videoId, order]);
  const words = useMemo(() => topWords(data?.comments ?? []), [data]);

  async function summarize() {
    setAiBusy(true);
    try {
      setAi(await api(`/api/video/${videoId}/comments`, { body: {} }));
    } catch {
    } finally {
      setAiBusy(false);
    }
  }

  if (!data) return <Loading label="Cargando comentarios…" />;
  if (data.disabled) return <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Este vídeo tiene los comentarios desactivados.</div>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" variant="outline" size="sm" value={order} onValueChange={(v) => v && setOrder(v as any)}>
          <ToggleGroupItem value="relevance">Más relevantes</ToggleGroupItem>
          <ToggleGroupItem value="time">Más recientes</ToggleGroupItem>
        </ToggleGroup>
        <span className="text-xs text-muted-foreground">
          {data.comments.length} de {numFull(total)} comentarios
        </span>
        <Button size="sm" className="ml-auto" onClick={summarize} disabled={aiBusy}>
          {aiBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} {ai ? 'Rehacer resumen' : 'Resumen con IA'}
        </Button>
      </div>
      {ai && <AiInsight ai={ai} />}
      {words.length > 0 && (
        <div className="flex flex-wrap gap-1">
          <span className="mr-1 self-center text-xs text-muted-foreground">Palabras que más se repiten:</span>
          {words.map(([w, n]) => (
            <Badge key={w} variant="secondary" className="font-normal">
              {w} <span className="ml-1 text-muted-foreground">{n}</span>
            </Badge>
          ))}
        </div>
      )}
      <div className="space-y-3">
        {data.comments.map((c) => (
          <div key={c.id} className="flex gap-3">
            <img src={c.authorAvatar} alt="" className="size-8 shrink-0 rounded-full bg-muted" referrerPolicy="no-referrer" loading="lazy" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium">{c.author}</span>
                <span className="text-muted-foreground">
                  {ago(c.publishedAt)}
                  {c.updated ? ' (editado)' : ''}
                </span>
              </div>
              <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed">{c.text}</p>
              <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <ThumbsUp className="size-3" /> {num(c.likes)}
                </span>
                {c.replies > 0 && <span>{c.replies} respuestas</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const STOP = new Set('the and you this that for with are was but not have just like what your they his her its from out all can one would about more when there their which been were has had who will how why que de la el en los las un una por con para del lo se no es al mas más muy pero como esto eso ya me te le les su sus mi yo tu si sí son hay fue ha he era este esta ese esa todo todos tan solo también porque cuando donde video vídeo videos vídeos'.split(' '));
function topWords(cs: Comment[]): [string, number][] {
  const m = new Map<string, number>();
  for (const c of cs)
    for (const w of new Set(
      c.text
        .toLowerCase()
        .replace(/[^\p{L}\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 3 && !STOP.has(w)),
    ))
      m.set(w, (m.get(w) ?? 0) + 1);
  return [...m].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 14);
}

function AiInsight({ ai }: { ai: any }) {
  const block = (title: string, items: string[] | undefined, tone: string) =>
    items?.length ? (
      <div className="rounded-lg border p-3">
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: tone }}>
          {title}
        </div>
        <ul className="list-disc space-y-1 pl-4 text-sm">
          {items.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4 text-warn" /> Lo que dice la audiencia
        {ai.sentimiento && <Badge variant="outline">{ai.sentimiento}</Badge>}
        <span className="text-xs font-normal text-muted-foreground">({ai.analyzed} comentarios)</span>
      </div>
      {ai.resumen && <p className="text-sm text-foreground/85">{ai.resumen}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {block('Lo que gusta', ai.gusta, 'var(--good)')}
        {block('Críticas', ai.critica, 'var(--bad)')}
        {block('Preguntas que se repiten', ai.preguntas, 'var(--info)')}
        {block('Ideas de vídeo que piden', ai.ideas, 'var(--warn)')}
      </div>
      {ai.ideas?.length > 0 && <IdeasToProject ideas={ai.ideas} />}
    </div>
  );
}

/** Proyectos para guardar cosas desde la ficha. */
function useProjects() {
  const [projects, setProjects] = useState<{ id: string; name: string; color: string }[]>([]);
  useEffect(() => {
    api<{ id: string; name: string; color: string }[]>('/api/projects', { silent: true }).then(setProjects).catch(() => {});
  }, []);
  return projects;
}

function IdeasToProject({ ideas }: { ideas: string[] }) {
  const projects = useProjects();
  const [pid, setPid] = useState('');
  if (!projects.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-3">
      <span className="text-xs text-muted-foreground">Llevar estas ideas al Kanban de</span>
      <Select value={pid} onValueChange={setPid}>
        <SelectTrigger size="sm" className="w-52">
          <SelectValue placeholder="Elige un proyecto" />
        </SelectTrigger>
        <SelectContent>
          {projects.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        size="sm"
        variant="secondary"
        disabled={!pid}
        onClick={async () => {
          await api<ContentItem[]>(`/api/projects/${pid}/items`, { body: { items: ideas.map((t) => ({ title: t, angle: 'Idea sacada de los comentarios de la audiencia', source: 'ai' })) } });
          toast.success(`${ideas.length} ideas añadidas al Kanban`);
        }}
      >
        <FolderKanban className="size-3.5" /> Añadir
      </Button>
    </div>
  );
}

function SaveToProject({ video }: { video: Detail['video'] }) {
  const projects = useProjects();
  if (!projects.length) return null;
  return (
    <Select
      value=""
      onValueChange={async (pid) => {
        await api(`/api/projects/${pid}/items`, {
          body: { title: `Inspirado en: ${video.title}`, angle: `Referencia de ${video.channelTitle} (${num(video.views)} vistas).`, format: video.isShort ? 'short' : 'long', inspiration: [{ id: video.id, thumbnail: video.thumbnail, title: video.title, views: video.views }] },
        });
        toast.success('Guardado como inspiración en el Kanban');
      }}
    >
      <SelectTrigger size="sm" className="w-auto gap-1.5">
        <FolderKanban className="size-3.5" /> <SelectValue placeholder="Guardar en proyecto" />
      </SelectTrigger>
      <SelectContent>
        {projects.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {p.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Details({ d }: { d: Detail }) {
  const v = d.video;
  const [more, setMore] = useState(false);
  const flags = [
    d.extra.definition && `Calidad ${d.extra.definition.toUpperCase()}`,
    d.extra.caption ? 'Con subtítulos' : 'Sin subtítulos subidos',
    d.extra.madeForKids ? 'Para niños' : null,
    d.extra.licensed ? 'Contenido con licencia' : null,
    ...d.extra.topics,
  ].filter(Boolean) as string[];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5">
        {flags.map((f) => (
          <Badge key={f} variant="outline" className="font-normal">
            {f}
          </Badge>
        ))}
      </div>
      <div>
        <div className="mb-2 flex items-center gap-2">
          <h4 className="text-sm font-semibold">Tags ({v.tags.length})</h4>
          {v.tags.length > 0 && (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => {
                navigator.clipboard.writeText(v.tags.join(', '));
                toast.success('Tags copiados');
              }}
            >
              <Copy className="size-3" /> Copiar
            </Button>
          )}
        </div>
        {v.tags.length ? (
          <div className="flex flex-wrap gap-1">
            {v.tags.map((t) => (
              <Badge key={t} variant="secondary" className="font-normal">
                {t}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Este vídeo no usa tags.</p>
        )}
      </div>
      <div>
        <h4 className="mb-2 text-sm font-semibold">Descripción</h4>
        <p className={cn('whitespace-pre-wrap text-sm leading-relaxed text-foreground/85', !more && 'line-clamp-[10]')}>{v.description || 'Sin descripción.'}</p>
        {v.description.split('\n').length > 10 && (
          <Button size="xs" variant="ghost" className="mt-1" onClick={() => setMore(!more)}>
            {more ? 'Ver menos' : 'Ver todo'}
          </Button>
        )}
      </div>
    </div>
  );
}
