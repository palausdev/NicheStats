import { useState } from 'react';
import { Ban, BarChart3, Clapperboard, LayoutDashboard, Lightbulb, Loader2, Plus, Sparkles, Stethoscope, StickyNote, Target, X } from 'lucide-react';
import { api } from '@/lib/api';
import type { AiStrategy, CompetitionAnalysis, Opportunity, ScoredVideo } from '@/lib/types';
import { ago, mult, num, pct } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Markdown, ScoreBadge, ChannelAvatar } from '@/components/app/shared';
import { BucketChart, TitleCompare } from '@/components/channel/ChannelAnalyzer';
import { openVideo } from '@/lib/video';

const KIND_ICON: Record<string, string> = { topic: '🎯', format: '🎬', cadence: '📅', title: '✍️', general: '🔎' };

export default function CompetitionPanel({
  boardId,
  analysis,
  setAnalysis,
  onClose,
  addNote,
  addStrategy,
  addVideo,
  hasTarget,
}: {
  boardId: string;
  analysis?: CompetitionAnalysis;
  setAnalysis: (a: CompetitionAnalysis) => void;
  onClose: () => void;
  addNote: (text: string, color?: string) => void;
  addStrategy: (a: CompetitionAnalysis) => void;
  addVideo: (v: ScoredVideo) => void;
  hasTarget: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [extra, setExtra] = useState('');

  async function generate() {
    setLoading(true);
    try {
      setAnalysis(await api<CompetitionAnalysis>(`/api/boards/${boardId}/analysis`, { body: {} }));
    } catch {
    } finally {
      setLoading(false);
    }
  }
  async function ai() {
    setAiLoading(true);
    try {
      setAnalysis(await api<CompetitionAnalysis>(`/api/boards/${boardId}/ai`, { body: { extra } }));
    } catch {
    } finally {
      setAiLoading(false);
    }
  }

  const a = analysis;
  return (
    <div className="absolute inset-y-0 right-0 z-20 flex w-full max-w-[620px] flex-col border-l bg-background/95 shadow-2xl backdrop-blur">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <BarChart3 className="size-4" />
        <div className="flex-1">
          <div className="font-semibold">Análisis de competencia</div>
          <div className="text-xs text-muted-foreground">{a ? `Generado ${ago(a.generatedAt)}` : 'Compara los canales del panel y detecta dónde tirar'}</div>
        </div>
        <Button size="sm" variant="secondary" onClick={generate} disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <BarChart3 className="size-4" />} {a ? 'Recalcular' : 'Generar'}
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </div>

      {!a ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-muted-foreground">
          <Lightbulb className="size-8" />
          <p>
            Añade tu canal como <b className="text-foreground">objetivo</b> y varios <b className="text-foreground">competidores</b>, y pulsa Generar. Cuesta ≈ 8 unidades por canal (o 0 si está en caché).
          </p>
          {!hasTarget && <p className="text-xs">Sin canal objetivo el análisis mostrará qué funciona en el nicho, pero no lo que te falta.</p>}
          <Button onClick={generate} disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : null} Generar análisis
          </Button>
        </div>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-5 p-4">
            <section>
              <h3 className="mb-2 text-sm font-semibold">Dónde tirar</h3>
              <div className="space-y-2">
                {a.recommendations.map((r, i) => (
                  <div key={i} className="group rounded-lg border bg-card p-3">
                    <div className="flex items-start gap-2">
                      <span>{KIND_ICON[r.kind]}</span>
                      <div className="flex-1">
                        <div className="text-sm font-medium">{r.title}</div>
                        <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{r.detail}</div>
                      </div>
                      <Button size="icon-xs" variant="ghost" title="Añadir como nota" className="opacity-0 group-hover:opacity-100" onClick={() => addNote(`${r.title}\n\n${r.detail}`, 'green')}>
                        <StickyNote className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <Tabs defaultValue="opps">
              <TabsList className="w-full">
                <TabsTrigger value="opps">Temas</TabsTrigger>
                <TabsTrigger value="outliers">Outliers</TabsTrigger>
                <TabsTrigger value="compare">Comparativa</TabsTrigger>
                <TabsTrigger value="format">Formato</TabsTrigger>
                <TabsTrigger value="ai">
                  <Sparkles className="size-3.5" /> IA
                </TabsTrigger>
              </TabsList>

              <TabsContent value="opps" className="mt-3 space-y-2">
                <p className="text-xs text-muted-foreground">Términos que rinden por encima de la media en los títulos de la competencia{hasTarget ? ', ordenados por los que menos has cubierto' : ''}.</p>
                {a.opportunities.length === 0 && <p className="text-sm text-muted-foreground">No hay suficientes datos. Añade más competidores.</p>}
                {a.opportunities.map((o) => (
                  <OpportunityCard key={o.term} o={o} hasTarget={hasTarget} onNote={() => addNote(`Tema: ${o.term}\n×${o.medianScore.toFixed(1)} sobre la media · ${o.competitorVideos} vídeos\nEj: ${o.examples[0]?.title ?? ''}`, 'yellow')} />
                ))}
              </TabsContent>

              <TabsContent value="outliers" className="mt-3">
                <div className="grid grid-cols-2 gap-2.5">
                  {a.topOutliers.map((v) => (
                    <div key={v.id} className="group overflow-hidden rounded-lg border bg-card">
                      <button type="button" onClick={() => openVideo(v.id)} className="relative block w-full">
                        <img src={v.thumbnail} alt="" className="aspect-video w-full object-cover" loading="lazy" />
                        <ScoreBadge score={v.score} className="dark absolute left-1.5 top-1.5 bg-black/70" />
                        {v.isShort && <span className="absolute bottom-1.5 right-1.5 rounded bg-[#d55181] px-1 text-[10px] font-semibold text-white">SHORT</span>}
                      </button>
                      <div className="p-2">
                        <div className="line-clamp-2 text-xs font-medium">{v.title}</div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <ChannelAvatar src={v.channelThumb} name={v.channelTitle} px={16} className="size-4" />
                          <span className="flex-1 truncate">{v.channelTitle}</span>
                          <span className="tabular-nums">{num(v.views)}</span>
                          <button title="Añadir al panel" onClick={() => addVideo(v)} className="rounded p-0.5 hover:bg-accent hover:text-foreground">
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </TabsContent>

              <TabsContent value="compare" className="mt-3">
                <div className="overflow-x-auto rounded-lg border">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Canal</TableHead>
                        <TableHead className="text-right">Subs</TableHead>
                        <TableHead className="text-right">Mediana</TableHead>
                        <TableHead className="text-right">Vistas/sub</TableHead>
                        <TableHead className="text-right">/sem</TableHead>
                        <TableHead className="text-right">Outliers</TableHead>
                        <TableHead className="text-right">Durac.</TableHead>
                        <TableHead className="text-right">Shorts</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[...(a.target ? [a.target] : []), ...[...a.rows].sort((x, y) => y.medianViews - x.medianViews)].map((r) => (
                        <TableRow key={r.channelId} className={cn(r.role === 'target' && 'bg-[#c98500]/10')}>
                          <TableCell>
                            <div className="flex max-w-[150px] items-center gap-1.5">
                              <ChannelAvatar src={r.thumbnail} name={r.title} px={20} className="size-5" />
                              <span className="truncate font-medium">{r.title}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{num(r.subscribers)}</TableCell>
                          <TableCell className="text-right tabular-nums">{num(r.medianViews)}</TableCell>
                          <TableCell className="text-right tabular-nums">{pct(r.viewsPerSub)}</TableCell>
                          <TableCell className="text-right tabular-nums">{r.uploadsPerWeek.toFixed(1)}</TableCell>
                          <TableCell className="text-right tabular-nums">{pct(r.outlierRate)}</TableCell>
                          <TableCell className="text-right tabular-nums">{r.avgDurationMin.toFixed(0)}m</TableCell>
                          <TableCell className="text-right tabular-nums">{pct(r.shortsShare)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              <TabsContent value="format" className="mt-3 space-y-3">
                <BucketChart title="Duración en la competencia" description="Mediana del multiplicador outlier por rango de duración." data={a.bestDuration} />
                <BucketChart title="Día de publicación" data={a.bestWeekdays} />
                <TitleCompare outliers={a.titlePatterns.outliers} all={a.titlePatterns.rest} labels={['Outliers', 'Resto']} />
              </TabsContent>

              <TabsContent value="ai" className="mt-3 space-y-3">
                <p className="text-xs text-muted-foreground">Claude (con tu suscripción) lee las métricas, los outliers y tus notas del panel y te propone estrategia e ideas de vídeo. Tarda 30–90 s.</p>
                <Textarea placeholder="Opcional: contexto o petición extra (ej. «quiero hacer vídeos largos de 20 min sin salir en cámara»)" value={extra} onChange={(e) => setExtra(e.target.value)} rows={2} />
                <Button onClick={ai} disabled={aiLoading} className="w-full">
                  {aiLoading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {a.ai ? 'Regenerar estrategia' : 'Generar estrategia con IA'}
                </Button>
                {a.ai && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2">
                      <span className="text-[11px] text-muted-foreground">
                        {a.ai.model} · {ago(a.ai.generatedAt)}
                      </span>
                      <Button size="sm" onClick={() => addStrategy(a)}>
                        <LayoutDashboard className="size-3.5" /> Añadir al panel
                      </Button>
                    </div>
                    {a.ai.strategy ? <StrategyView s={a.ai.strategy} /> : <div className="rounded-lg border bg-card p-4"><Markdown>{a.ai.text}</Markdown></div>}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function OpportunityCard({ o, hasTarget, onNote }: { o: Opportunity; hasTarget: boolean; onNote: () => void }) {
  return (
    <div className="group rounded-lg border bg-card p-3">
      <div className="flex items-center gap-2">
        <span className="font-medium">{o.term}</span>
        <ScoreBadge score={o.medianScore} />
        <span className="text-xs text-muted-foreground">
          {o.competitorVideos} vídeos · med. {num(o.medianViews)}
        </span>
        {hasTarget && (
          <span className={cn('ml-auto rounded px-1.5 py-0.5 text-[10px] font-semibold', o.coveredByTarget ? 'bg-muted text-muted-foreground' : 'bg-[#199e70]/20 text-good')}>
            {o.coveredByTarget ? `Lo has tocado ${o.coveredByTarget}×` : 'Sin cubrir'}
          </span>
        )}
        <Button size="icon-xs" variant="ghost" title="Añadir como nota" className={cn(!hasTarget && 'ml-auto', 'opacity-0 group-hover:opacity-100')} onClick={onNote}>
          <StickyNote className="size-3" />
        </Button>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {o.examples.map((e) => (
          <button key={e.id} type="button" onClick={() => openVideo(e.id)} title={`${e.title} — ${e.channelTitle}`} className="relative block overflow-hidden rounded">
            <img src={e.thumbnail} alt="" className="aspect-video w-full object-cover" loading="lazy" />
            <span className="dark absolute bottom-0.5 left-0.5 rounded bg-black/75 px-1 text-[10px] font-semibold text-hot">{mult(e.score)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const ANGLE_COLORS = ['#3987e5', '#d95926', '#199e70', '#d55181', '#c98500'];

/** Estrategia de la IA en tarjetas (la misma estructura que se añade al panel). */
function StrategyView({ s }: { s: AiStrategy }) {
  const f = s.formato ?? {};
  return (
    <div className="space-y-3">
      <div className="rounded-xl border bg-card p-4" style={{ borderTop: '3px solid #8fbcf3' }}>
        <div className="mb-1 flex items-center gap-2 font-semibold">
          <Stethoscope className="size-4 text-info" /> {s.titulo}
        </div>
        <Markdown>{s.diagnostico}</Markdown>
        {s.avisos?.length ? (
          <div className="mt-2 space-y-1 rounded-lg border border-[#c98500]/40 bg-[#c98500]/10 p-2.5 text-xs text-warn">
            {s.avisos.map((w, i) => (
              <div key={i}>⚠️ {w}</div>
            ))}
          </div>
        ) : null}
      </div>
      {s.angulos.map((a, i) => {
        const color = ANGLE_COLORS[i % ANGLE_COLORS.length];
        const ideas = s.ideas.filter((x) => x.grupo === i + 1);
        return (
          <div key={i} className="rounded-xl border bg-card p-4" style={{ borderTop: `3px solid ${color}` }}>
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color }}>
              Ángulo {i + 1}
            </div>
            <div className="mb-2 flex items-center gap-2 font-semibold">
              <Target className="size-4" style={{ color }} /> {a.nombre}
            </div>
            <ul className="mb-2 list-disc space-y-0.5 pl-4 text-sm text-foreground/85">
              {a.evidencia.map((e, j) => (
                <li key={j}>{e}</li>
              ))}
            </ul>
            <p className="text-sm">
              <b>Por qué:</b> <span className="text-foreground/85">{a.porque}</span>
            </p>
            <p className="mt-1 text-sm">
              <b>Qué hacer:</b> <span className="text-foreground/85">{a.recomendacion}</span>
            </p>
            {ideas.length > 0 && (
              <div className="mt-3 space-y-2 border-t pt-3">
                {ideas.map((x, j) => (
                  <div key={j} className="rounded-lg bg-muted/50 p-2.5" style={{ borderLeft: `3px solid ${color}` }}>
                    <div className="text-sm font-medium">{x.titulo}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{x.angulo}</div>
                    <div className="mt-1 text-xs text-violet">🎨 {x.miniatura}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border bg-card p-4" style={{ borderTop: '3px solid #c98500' }}>
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <Clapperboard className="size-4 text-warn" /> Formato y cadencia
          </div>
          <ul className="space-y-1 text-sm text-foreground/85">
            {f.duracion && <li><b>Duración:</b> {f.duracion}</li>}
            {f.shorts && <li><b>Shorts:</b> {f.shorts}</li>}
            {f.frecuencia && <li><b>Frecuencia:</b> {f.frecuencia}</li>}
            {f.dia && <li><b>Día:</b> {f.dia}</li>}
            {f.notas && <li>{f.notas}</li>}
          </ul>
        </div>
        <div className="rounded-xl border bg-card p-4" style={{ borderTop: '3px solid #d03b3b' }}>
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <Ban className="size-4 text-bad" /> Qué evitar
          </div>
          <ul className="list-disc space-y-1 pl-4 text-sm text-foreground/85">
            {(s.evitar ?? []).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
