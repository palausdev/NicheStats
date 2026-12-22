import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, FileText, Link2, Sparkles, Trash2, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { ContentItem, ContentStatus, ProjectSummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { openVideo } from '@/lib/video';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Empty, Loading } from '@/components/app/shared';
import { dayLabel, dateKind, nextStep, STAGES, stageOf } from './content';

interface Published {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail: string;
}

const SAVE_FIELDS = ['title', 'angle', 'notes', 'thumbnail', 'formula', 'format', 'scheduledAt', 'status', 'publishedVideoId'] as const;

/** Espacio de trabajo de un vídeo: etapas, siguiente paso, miniatura y notas. Guarda solo. */
export default function VideoWorkspace({ projectId, itemId }: { projectId: string; itemId: string }) {
  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [d, setD] = useState<ContentItem | null>(null);
  const [missing, setMissing] = useState(false);
  const [save, setSave] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const [tab, setTab] = useState('miniatura');
  const [linking, setLinking] = useState(false);
  const [candidate, setCandidate] = useState<Published | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<ContentItem | null>(null);

  useEffect(() => {
    api<{ project: ProjectSummary; items: ContentItem[] }>(`/api/projects/${projectId}`)
      .then((r) => {
        setProject(r.project);
        const it = r.items.find((i) => i.id === itemId);
        if (!it) return setMissing(true);
        setD(it);
        if (new URLSearchParams(window.location.search).get('publicar') === '1') findPublished(it);
      })
      .catch(() => setMissing(true));
  }, [projectId, itemId]);

  // Guardar lo pendiente al salir de la página
  useEffect(() => {
    const flush = () => {
      const next = pending.current;
      if (!next) return;
      const body = JSON.stringify(Object.fromEntries(SAVE_FIELDS.map((k) => [k, next[k] ?? ''])));
      fetch(`/api/items/${itemId}`, { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json' }, body });
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, [itemId]);

  async function persist(next: ContentItem) {
    pending.current = null;
    setSave('saving');
    try {
      const body = Object.fromEntries(SAVE_FIELDS.map((k) => [k, next[k] ?? '']));
      await api<ContentItem>(`/api/items/${itemId}`, { method: 'PUT', body });
      setSave((s) => (s === 'saving' ? 'saved' : s));
    } catch {
      setSave('dirty');
    }
  }

  /** Cambia campos; los de texto se guardan al dejar de escribir y el resto al momento. */
  function set(patch: Partial<ContentItem>, now = false) {
    if (!d) return;
    const next = { ...d, ...patch };
    setD(next);
    setSave('dirty');
    pending.current = next;
    clearTimeout(timer.current);
    if (now) persist(next);
    else timer.current = setTimeout(() => persist(next), 700);
  }

  function setStatus(status: ContentStatus) {
    if (!d || status === d.status) return;
    set({ status }, true);
  }

  async function findPublished(it = d) {
    if (!it) return;
    const r = await api<{ matches: { itemId: string; video: Published }[] }>(`/api/projects/${projectId}/published`, { silent: true }).catch(() => null);
    const m = r?.matches.find((x) => x.itemId === it.id);
    if (m) setCandidate(m.video);
    else {
      setLinking(true);
      toast('No lo encuentro en tu canal todavía', { description: 'Si ya está publicado, pega su enlace. La app revisa los vídeos nuevos de tu canal cada 30 minutos.' });
    }
  }

  async function confirmCandidate() {
    if (!candidate || !d) return;
    const it = await api<ContentItem>(`/api/projects/${projectId}/published`, { body: { action: 'link', itemId: d.id, videoId: candidate.id } });
    setD(it);
    setCandidate(null);
    toast.success('Movido a Subido');
  }

  async function remove() {
    if (!d || !confirm(`¿Borrar «${d.title}»? No se puede deshacer.`)) return;
    clearTimeout(timer.current);
    pending.current = null;
    await api(`/api/items/${d.id}`, { method: 'DELETE' });
    location.href = `/projects/${projectId}`;
  }

  if (missing)
    return (
      <Empty icon={<FileText className="size-8" />} title="Este vídeo ya no existe">
        <a href={`/projects/${projectId}`} className="text-info hover:underline">
          Volver al proyecto
        </a>
      </Empty>
    );
  if (!project || !d) return <Loading label="Cargando vídeo…" />;

  const stageIdx = STAGES.findIndex((s) => s.key === d.status);
  const step = nextStep(d);
  const style = project.thumbnailStyles.find((s) => s.nombre === d.formula);

  function runStep() {
    if (!d) return;
    if (step.action === 'write') setStatus('guion');
    else if (step.action === 'edit') setStatus('edicion');
    else if (step.action === 'ready') setStatus('preparado');
    else if (step.action === 'publish') findPublished();
    else if (step.action === 'stats') d.publishedVideoId ? openVideo(d.publishedVideoId) : setLinking(true);
    else if (step.action === 'restore') setStatus('idea');
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-3 flex items-center gap-3 text-sm">
        <a href={`/projects/${projectId}`} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> {project.name}
        </a>
        <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
          {save === 'saving' ? 'Guardando…' : save === 'dirty' ? 'Cambios sin guardar' : 'Guardado'}
        </span>
      </div>

      {/* Cabecera: título editable y datos clave */}
      <header className="mb-6 space-y-3">
        <TitleInput value={d.title} onChange={(title) => set({ title })} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <DateButton value={d.scheduledAt} kind={dateKind(d)} onChange={(scheduledAt) => set({ scheduledAt }, true)} />
          <div className="flex rounded-lg border p-0.5">
            {(['long', 'short'] as const).map((f) => (
              <button key={f} type="button" onClick={() => set({ format: f }, true)} className={cn('rounded-md px-2.5 py-0.5 text-xs font-medium', d.format === f ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {f === 'long' ? 'Vídeo largo' : 'Short'}
              </button>
            ))}
          </div>
          {d.formula && (
            <button type="button" onClick={() => setTab('miniatura')} className="rounded-lg border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground">
              Miniatura: <span className="text-foreground">{d.formula}</span>
            </button>
          )}
          {d.source === 'ai' && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Sparkles className="size-3.5 text-warn" /> Idea de la IA
            </span>
          )}
        </div>
      </header>

      {/* Etapas */}
      {d.status === 'descartado' ? (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-bad/30 bg-bad/8 px-4 py-3 text-sm">
          <span className="flex-1">Este vídeo está descartado.</span>
          <Button size="sm" variant="outline" onClick={() => setStatus('idea')}>
            <Undo2 className="size-4" /> Recuperar como idea
          </Button>
        </div>
      ) : (
        <ol className="mb-6 grid grid-cols-5 gap-2" aria-label="Etapas del vídeo">
          {STAGES.map((s, i) => {
            const cur = i === stageIdx;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  aria-current={cur ? 'step' : undefined}
                  onClick={() => setStatus(s.key)}
                  className={cn('flex w-full flex-col gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors', cur ? 'border-foreground/20 bg-card font-semibold shadow-xs' : 'border-transparent hover:bg-muted/60', i <= stageIdx ? 'text-foreground' : 'text-muted-foreground')}
                >
                  <span className="h-1 rounded-full" style={{ background: i <= stageIdx ? s.color : 'var(--muted)' }} />
                  <span className="flex items-center gap-1.5 truncate">
                    {i < stageIdx && <Check className="size-3.5 shrink-0" />}
                    {s.key === 'idea' ? 'Idea' : s.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          {/* Siguiente paso */}
          {d.status !== 'descartado' && (
            <section className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card px-5 py-4" style={{ borderLeft: `3px solid ${stageOf(d.status).color}` }}>
              <div className="min-w-56 flex-1">
                <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Siguiente paso</div>
                <div className="font-semibold">{step.title}</div>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </div>
              <Button onClick={runStep}>
                {step.cta} <ArrowRight className="size-4" />
              </Button>
            </section>
          )}
          {candidate && (
            <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-good/30 bg-good/8 px-4 py-3">
              <button type="button" onClick={() => openVideo(candidate.id)} className="shrink-0">
                <img src={candidate.thumbnail} alt="" className="h-12 w-[86px] rounded-md object-cover" />
              </button>
              <p className="min-w-56 flex-1 text-sm">
                ¿Es este? <b className="font-medium">«{candidate.title}»</b>, publicado el {dayLabel(candidate.publishedAt.slice(0, 10))}.
              </p>
              <Button size="sm" onClick={confirmCandidate}>
                Sí, mover a Subido
              </Button>
              <Button size="sm" variant="ghost" onClick={() => (setCandidate(null), setLinking(true))}>
                No es este
              </Button>
            </section>
          )}

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList variant="line">
              <TabsTrigger value="miniatura">Miniatura</TabsTrigger>
              <TabsTrigger value="notas">Notas</TabsTrigger>
            </TabsList>

            <TabsContent value="miniatura" className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <div className="text-sm font-medium">Estilo</div>
                {project.thumbnailStyles.length ? (
                  <Select value={d.formula ?? ''} onValueChange={(v) => set({ formula: v }, true)}>
                    <SelectTrigger className="w-full max-w-sm">
                      <SelectValue placeholder="Elige un estilo del proyecto" />
                    </SelectTrigger>
                    <SelectContent>
                      {[...new Set([...project.thumbnailStyles.map((s) => s.nombre), ...(d.formula ? [d.formula] : [])])].map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <>
                    <Input className="max-w-sm" value={d.formula ?? ''} onChange={(e) => set({ formula: e.target.value })} placeholder="Ej.: Póster épico de película" />
                    <p className="text-xs text-muted-foreground">
                      Guarda tus estilos en{' '}
                      <a href={`/projects/${projectId}?tab=recursos&recurso=miniaturas`} className="text-info hover:underline">
                        Recursos
                      </a>{' '}
                      para elegirlos aquí.
                    </p>
                  </>
                )}
              </div>
              {style && (
                <div className="rounded-xl bg-muted/50 p-4 text-sm">
                  {style.descripcion && <p className="text-muted-foreground">{style.descripcion}</p>}
                  {style.elementos?.length ? (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-foreground/85">
                      {style.elementos.map((e, j) => (
                        <li key={j}>{e}</li>
                      ))}
                    </ul>
                  ) : null}
                  {style.examples?.length ? (
                    <div className="mt-3 grid grid-cols-4 gap-1.5">
                      {style.examples.slice(0, 4).map((t) => (
                        <button key={t.id} type="button" onClick={() => openVideo(t.id)} title={t.title}>
                          <img src={t.thumbnail} alt="" className="aspect-video w-full rounded object-cover" />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
              <div className="space-y-1.5">
                <div className="text-sm font-medium">Concepto de esta miniatura</div>
                <Textarea rows={4} value={d.thumbnail ?? ''} onChange={(e) => set({ thumbnail: e.target.value })} placeholder="Qué sale, qué texto lleva y qué colores. Ej.: la troca partida en dos, años en rojo a la izquierda y el año joya en verde." />
              </div>
            </TabsContent>

            <TabsContent value="notas" className="mt-4">
              <Textarea rows={14} className="min-h-72" value={d.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Fuentes, enlaces, gancho de los primeros 30 segundos, tomas que faltan…" />
            </TabsContent>
          </Tabs>
        </div>

        {/* Lateral */}
        <aside className="space-y-5">
          <section className="space-y-1.5">
            <div className="text-sm font-semibold">De qué va</div>
            <Textarea rows={5} value={d.angle ?? ''} onChange={(e) => set({ angle: e.target.value })} placeholder="1-2 frases: qué cuenta y por qué puede funcionar." className="text-sm" />
          </section>
          {d.inspiration.length > 0 && (
            <section className="space-y-1.5">
              <div className="text-sm font-semibold">Inspirado en</div>
              <div className="grid grid-cols-3 gap-1.5">
                {d.inspiration.map((t) => (
                  <button key={t.id} type="button" onClick={() => openVideo(t.id)} title={t.title}>
                    <img src={t.thumbnail} alt="" className="aspect-video w-full rounded object-cover" />
                  </button>
                ))}
              </div>
            </section>
          )}
          {(d.publishedVideoId || linking) && (
            <section className="space-y-1.5">
              <div className="text-sm font-semibold">Vídeo publicado</div>
              <div className="flex gap-1">
                <Input
                  autoFocus={linking && !d.publishedVideoId}
                  value={d.publishedVideoId ?? ''}
                  onChange={(e) => set({ publishedVideoId: e.target.value })}
                  placeholder="Enlace o ID de YouTube"
                  className="h-8 text-sm"
                />
                {linking && !d.publishedVideoId && (
                  <Button size="icon-sm" variant="ghost" onClick={() => setLinking(false)} aria-label="Cancelar">
                    <X className="size-4" />
                  </Button>
                )}
              </div>
              {d.publishedVideoId && /^[\w-]{11}$/.test(d.publishedVideoId) && (
                <button type="button" onClick={() => openVideo(d.publishedVideoId!)} className="text-xs text-info hover:underline">
                  Ver la ficha del vídeo
                </button>
              )}
              {d.publishedVideoId && d.status !== 'subido' && (
                <Button size="xs" variant="outline" onClick={() => setStatus('subido')}>
                  Marcar como Subido
                </Button>
              )}
            </section>
          )}
          <section className="flex flex-col items-start gap-0.5 border-t pt-4 text-sm">
            {!d.publishedVideoId && !linking && (
              <Button variant="ghost" size="sm" onClick={() => setLinking(true)}>
                <Link2 className="size-4" /> Vincular con un vídeo publicado
              </Button>
            )}
            {d.status !== 'descartado' && (
              <Button variant="ghost" size="sm" onClick={() => setStatus('descartado')}>
                <X className="size-4" /> Descartar
              </Button>
            )}
            <Button variant="ghost" size="sm" className="text-bad hover:text-bad" onClick={remove}>
              <Trash2 className="size-4" /> Borrar
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}

/** Título grande que crece con el texto. */
function TitleInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      aria-label="Título del vídeo"
      className="w-full resize-none overflow-hidden rounded-lg bg-transparent text-2xl font-semibold leading-tight tracking-tight outline-none focus-visible:bg-muted/40"
    />
  );
}

/** Fecha prevista: chip con «Hoy», «vie 4 dic»… que abre el selector de fecha. */
function DateButton({ value, kind, onChange }: { value?: string; kind: ReturnType<typeof dateKind>; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const tone = kind === 'late' ? 'border-hot/40 text-hot' : kind === 'today' ? 'border-info/40 text-info' : 'text-foreground';
  return (
    <span className="relative">
      <button type="button" onClick={() => ref.current?.showPicker?.()} className={cn('rounded-lg border px-2.5 py-1 text-xs font-medium', tone)}>
        {value ? `${dayLabel(value)}${kind === 'late' ? ' · fecha pasada' : ''}` : 'Sin fecha'}
      </button>
      <input ref={ref} type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value)} tabIndex={-1} aria-hidden className="pointer-events-none absolute top-full left-0 h-0 w-0 opacity-0" />
    </span>
  );
}
