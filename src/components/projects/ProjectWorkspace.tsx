import { useEffect, useState } from 'react';
import { ArrowLeft, Columns3, Download, List, Loader2, Palette, Plus, Search, Settings2, Sparkles, SquareKanban, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { ContentItem, ContentStatus, Project, ProjectSummary, ThumbnailStyle } from '@/lib/types';
import { ago, num, ytChannel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { openVideo } from '@/lib/video';
import { truncate } from '@/lib/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChannelAvatar, Empty, ExtLink, Loading } from '@/components/app/shared';
import Kanban from './Kanban';
import ContentList from './ContentList';
import { DISCARDED, STAGES, stageOf, videoUrl } from './content';
import WeekView from './WeekView';
import { PROJECT_COLORS } from './ProjectsList';

interface BoardRow {
  id: string;
  name: string;
  updatedAt: string;
  channels: number;
  ideas: number;
}

type Tab = 'contenido' | 'calendario' | 'recursos';
type View = 'tablero' | 'lista';
type Resource = 'paneles' | 'miniaturas';
// Las pestañas antiguas siguen funcionando en los enlaces guardados
const OLD_TABS: Record<string, [Tab, Resource?]> = { kanban: ['contenido'], semana: ['calendario'], paneles: ['recursos', 'paneles'], miniaturas: ['recursos', 'miniaturas'], canal: ['contenido'] };
const VIEW_KEY = 'nf-content-view';

function initialTab(): [Tab, Resource] {
  if (typeof window === 'undefined') return ['contenido', 'paneles'];
  const q = new URLSearchParams(window.location.search);
  const t = q.get('tab') ?? 'contenido';
  const r = (q.get('recurso') as Resource) ?? 'paneles';
  if (t === 'contenido' || t === 'calendario' || t === 'recursos') return [t, r];
  const [nt, nr] = OLD_TABS[t] ?? ['contenido'];
  return [nt, nr ?? r];
}

export default function ProjectWorkspace({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [boards, setBoards] = useState<BoardRow[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [[tab, resource], setTabState] = useState<[Tab, Resource]>(initialTab);
  const setTab = (t: Tab) => setTabState([t, resource]);
  const setResource = (r: Resource) => setTabState([tab, r]);

  const load = () =>
    api<{ project: ProjectSummary; items: ContentItem[]; boards: BoardRow[] }>(`/api/projects/${projectId}`).then((r) => {
      setProject(r.project);
      setItems(r.items);
      setBoards(r.boards);
    });
  useEffect(() => {
    load().catch(() => {});
    if (new URLSearchParams(window.location.search).get('ideas') === '1') setAiOpen(true);
  }, [projectId]);
  useEffect(() => {
    history.replaceState(null, '', tab === 'recursos' ? `?tab=recursos&recurso=${resource}` : `?tab=${tab}`);
  }, [tab, resource]);

  if (!project) return <Loading label="Cargando proyecto…" />;
  const ch = project.channel;
  const meta = ch ? [ch.handle ?? ch.title, `${num(ch.subscribers)} suscriptores`, `${num(ch.videoCount)} vídeos`] : ['Sin canal vinculado'];

  return (
    <div className="mx-auto max-w-[1500px]">
      <a href="/projects" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Proyectos
      </a>
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <span className="shrink-0 rounded-full" style={{ boxShadow: `0 0 0 3px ${project.color}40` }}>
          {ch ? (
            <ChannelAvatar src={ch.thumbnail} name={ch.title} px={44} className="size-11" />
          ) : (
            <span className="flex size-11 items-center justify-center rounded-full text-lg font-semibold text-white" style={{ background: project.color }}>
              {project.name[0]?.toUpperCase()}
            </span>
          )}
        </span>
        <div className="min-w-48 flex-1">
          <h1 className="text-xl font-semibold leading-tight tracking-tight">{project.name}</h1>
          <div className="text-sm text-muted-foreground">
            {ch ? <ExtLink href={ytChannel(ch.id)}>{meta[0]}</ExtLink> : meta[0]}
            {meta.slice(1).map((m) => ` · ${m}`)}
            {!ch && (
              <button type="button" onClick={() => setSettingsOpen(true)} className="ml-2 text-info hover:underline">
                Vincular canal
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setAiOpen(true)}>
            <Sparkles className="size-4 text-violet" /> Ideas con IA
          </Button>
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="size-4" /> Nuevo vídeo
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setSettingsOpen(true)} title="Ajustes del proyecto" aria-label="Ajustes del proyecto">
            <Settings2 className="size-4" />
          </Button>
        </div>
      </header>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList variant="line" className="mb-1">
          <TabsTrigger value="contenido">Contenido</TabsTrigger>
          <TabsTrigger value="calendario">Calendario</TabsTrigger>
          <TabsTrigger value="recursos">Recursos</TabsTrigger>
        </TabsList>
        <TabsContent value="contenido" className="mt-4">
          <ContentTab project={project} items={items} setItems={setItems} onIdeas={() => setAiOpen(true)} />
        </TabsContent>
        <TabsContent value="calendario" className="mt-4">
          <WeekView items={items} setItems={setItems} />
        </TabsContent>
        <TabsContent value="recursos" className="mt-4">
          <ToggleGroup type="single" variant="outline" size="sm" value={resource} onValueChange={(v) => v && setResource(v as Resource)} className="mb-4">
            <ToggleGroupItem value="paneles">Paneles de competencia · {boards.length}</ToggleGroupItem>
            <ToggleGroupItem value="miniaturas">Estilos de miniatura · {project.thumbnailStyles.length}</ToggleGroupItem>
          </ToggleGroup>
          {resource === 'paneles' && <ProjectBoards project={project} boards={boards} reload={load} />}
          {resource === 'miniaturas' && <ThumbnailStyles project={project} items={items} onChange={(p) => setProject({ ...project, ...p })} hasBoards={boards.length > 0} />}
        </TabsContent>
      </Tabs>

      <AiIdeasDialog
        open={aiOpen}
        onOpenChange={setAiOpen}
        project={project}
        onAdded={(list) => {
          setItems((all) => [...all, ...list]);
          setTab('contenido');
        }}
      />
      <NewVideoDialog open={newOpen} onOpenChange={setNewOpen} project={project} onAdded={(it) => setItems((all) => [...all, it])} />
      <ProjectSettings open={settingsOpen} onOpenChange={setSettingsOpen} project={project} onSaved={load} />
    </div>
  );
}

function ContentTab({
  project,
  items,
  setItems,
  onIdeas,
}: {
  project: ProjectSummary;
  items: ContentItem[];
  setItems: (f: (x: ContentItem[]) => ContentItem[]) => void;
  onIdeas: () => void;
}) {
  const [q, setQ] = useState('');
  const [showDiscarded, setShowDiscarded] = useState(false);
  const [view, setViewState] = useState<View>(() => (typeof window !== 'undefined' && localStorage.getItem(VIEW_KEY) === 'lista' ? 'lista' : 'tablero'));
  const setView = (v: View) => {
    setViewState(v);
    localStorage.setItem(VIEW_KEY, v);
  };
  const needle = q.trim().toLowerCase();
  const visible = items.filter((i) => !needle || i.title.toLowerCase().includes(needle));
  const discarded = items.filter((i) => i.status === 'descartado').length;
  const columns = showDiscarded ? [...STAGES, DISCARDED] : STAGES;
  const props = { project, items: visible, columns, setItems };

  return (
    <div className="space-y-4">
      <PublishedNotices project={project} items={items} setItems={setItems} />
      {items.length === 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
          <span className="flex-1">Aún no hay vídeos. Pide ideas a Claude a partir de tu canal y tus paneles, escribe las tuyas en «Ideas» o envíalas desde un panel de competencia.</span>
          <Button size="sm" variant="outline" onClick={onIdeas}>
            <Sparkles className="size-4 text-violet" /> Generar ideas con IA
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="h-8 w-48 pl-8" />
        </div>
        {discarded > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setShowDiscarded(!showDiscarded)}>
            {showDiscarded ? 'Ocultar descartadas' : `Ver descartadas (${discarded})`}
          </Button>
        )}
        <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={(v) => v && setView(v as View)} className="ml-auto">
          <ToggleGroupItem value="tablero" aria-label="Vista de tablero">
            <Columns3 className="size-4" /> Tablero
          </ToggleGroupItem>
          <ToggleGroupItem value="lista" aria-label="Vista de lista">
            <List className="size-4" /> Lista
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {view === 'tablero' ? <Kanban {...props} /> : <ContentList {...props} />}
    </div>
  );
}

interface Published {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail: string;
  isShort: boolean;
  views: number;
}

/** Avisos de vídeos publicados en el canal: los que encajan con una tarjeta y los que no tienen tarjeta. */
function PublishedNotices({ project, items, setItems }: { project: ProjectSummary; items: ContentItem[]; setItems: (f: (x: ContentItem[]) => ContentItem[]) => void }) {
  const [data, setData] = useState<{ matches: { itemId: string; video: Published }[]; orphans: Published[] } | null>(null);
  useEffect(() => {
    if (project.channelId) api<typeof data>(`/api/projects/${project.id}/published`, { silent: true }).then(setData).catch(() => {});
  }, [project.id, project.channelId]);
  if (!data) return null;
  const matches = data.matches.filter((m) => items.some((i) => i.id === m.itemId && i.status !== 'subido'));
  if (!matches.length && !data.orphans.length) return null;
  const day = (d: string) => new Date(d).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');
  const drop = (videoId: string) => setData((d) => d && { matches: d.matches.filter((m) => m.video.id !== videoId), orphans: d.orphans.filter((o) => o.id !== videoId) });

  async function link(itemId: string, v: Published) {
    const it = await api<ContentItem>(`/api/projects/${project.id}/published`, { body: { action: 'link', itemId, videoId: v.id } });
    setItems((all) => all.map((i) => (i.id === it.id ? it : i)));
    drop(v.id);
    toast.success('Movido a Subido');
  }
  async function add(v: Published) {
    const it = await api<ContentItem>(`/api/projects/${project.id}/published`, { body: { action: 'add', videoId: v.id } });
    setItems((all) => [...all, it]);
    drop(v.id);
    toast.success('Añadido a Subido');
  }
  async function dismiss(videoId: string, itemId?: string) {
    drop(videoId);
    await api(`/api/projects/${project.id}/published`, { body: { action: 'dismiss', videoId, itemId }, silent: true });
  }

  const total = matches.length + data.orphans.length;
  return (
    <section className="rounded-2xl border bg-card">
      <div className="flex items-center gap-2 px-4 pt-3 pb-1 text-sm">
        <span className="size-2 rounded-full bg-good" />
        <span className="font-semibold">Publicado en tu canal</span>
        <span className="text-muted-foreground">{total === 1 ? '1 vídeo por revisar' : `${total} vídeos por revisar`}</span>
      </div>
      <ul className="divide-y">
        {matches.map((m) => {
          const it = items.find((i) => i.id === m.itemId)!;
          return (
            <li key={m.itemId} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <Thumb v={m.video} />
              <div className="min-w-56 flex-1 text-sm">
                <div className="line-clamp-1 font-medium">{m.video.title}</div>
                <div className="text-xs text-muted-foreground">
                  {day(m.video.publishedAt)} · parece la tarjeta de <b className="font-medium text-foreground">{stageOf(it.status).label}</b>
                  {it.title !== m.video.title && <> «{truncate(it.title, 60)}»</>}
                </div>
              </div>
              <Button size="sm" onClick={() => link(m.itemId, m.video)}>
                Mover a Subido
              </Button>
              <Button size="sm" variant="ghost" onClick={() => dismiss(m.video.id, m.itemId)}>
                No es este
              </Button>
            </li>
          );
        })}
        {data.orphans.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <Thumb v={v} />
            <div className="min-w-56 flex-1 text-sm">
              <div className="line-clamp-1 font-medium">{v.title}</div>
              <div className="text-xs text-muted-foreground">{day(v.publishedAt)} · sin tarjeta en el proyecto</div>
            </div>
            <Button size="sm" variant="outline" onClick={() => add(v)}>
              Añadir como Subido
            </Button>
            <Button size="sm" variant="ghost" onClick={() => dismiss(v.id)}>
              Ignorar
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Thumb({ v }: { v: Published }) {
  return (
    <button type="button" onClick={() => openVideo(v.id)} className="shrink-0" title="Abrir la ficha del vídeo">
      <img src={v.thumbnail} alt="" className="h-9 w-16 rounded-md object-cover" />
    </button>
  );
}

function NewVideoDialog({ open, onOpenChange, project, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; project: Project; onAdded: (i: ContentItem) => void }) {
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<'long' | 'short'>(project.format === 'shorts' ? 'short' : 'long');
  const [status, setStatus] = useState<ContentStatus>('idea');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  async function create(openAfter: boolean) {
    setBusy(true);
    try {
      const [it] = await api<ContentItem[]>(`/api/projects/${project.id}/items`, { body: { title, format, status, scheduledAt: date || undefined } });
      onAdded(it);
      setTitle('');
      setDate('');
      onOpenChange(false);
      if (openAfter) location.href = videoUrl(it);
      else toast.success('Vídeo añadido', { action: { label: 'Abrir', onClick: () => (location.href = videoUrl(it)) } });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nuevo vídeo</DialogTitle>
          <DialogDescription>Ponle un título provisional; lo demás lo completas en su página.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) create(false);
          }}
        >
          <Textarea autoFocus rows={2} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título del vídeo" className="font-medium" />
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <Label>Formato</Label>
              <ToggleGroup type="single" variant="outline" size="sm" value={format} onValueChange={(v) => v && setFormat(v as any)}>
                <ToggleGroupItem value="long">Largo</ToggleGroupItem>
                <ToggleGroupItem value="short">Short</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div className="space-y-1.5">
              <Label>Etapa</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as ContentStatus)}>
                <SelectTrigger size="sm" className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STAGES.map((c) => (
                    <SelectItem key={c.key} value={c.key}>
                      <span className="inline-block size-2 rounded-full" style={{ background: c.color }} />
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nv-date">Publicación prevista</Label>
              <Input id="nv-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-7 w-40" />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="ghost" disabled={busy || !title.trim()} onClick={() => create(true)}>
              Crear y abrir
            </Button>
            <Button type="submit" disabled={busy || !title.trim()}>
              {busy && <Loader2 className="size-4 animate-spin" />} Crear
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AiIdeasDialog({ open, onOpenChange, project, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; project: Project; onAdded: (l: ContentItem[]) => void }) {
  const [count, setCount] = useState('6');
  const [extra, setExtra] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      const list = await api<ContentItem[]>(`/api/projects/${project.id}/ai-ideas`, { body: { count: +count, extra } });
      onAdded(list);
      toast.success(`${list.length} ideas nuevas en la columna «Ideas»`);
      onOpenChange(false);
      setExtra('');
    } catch {
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ideas con IA para «{project.name}»</DialogTitle>
          <DialogDescription>Claude mira tu canal (tus outliers), los outliers de los paneles del proyecto y tus estilos de miniatura, y propone vídeos que no tengas ya en el Kanban.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>¿Cuántas?</Label>
            <ToggleGroup type="single" variant="outline" size="sm" value={count} onValueChange={(v) => v && setCount(v)}>
              {['3', '6', '10'].map((n) => (
                <ToggleGroupItem key={n} value={n} className="px-4">
                  {n}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="space-y-1.5">
            <Label>Petición (opcional)</Label>
            <Textarea rows={3} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Ej.: ideas para Shorts que lleven tráfico a mis vídeos largos; temas de la Segunda Guerra Mundial en el Pacífico…" />
          </div>
          <div className="flex items-center justify-between border-t pt-4">
            <span className="text-xs text-muted-foreground">Usa tu suscripción de Claude · 30-90 s</span>
            <Button onClick={go} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {busy ? 'Pensando…' : 'Generar ideas'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProjectSettings({ open, onOpenChange, project, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; project: ProjectSummary; onSaved: () => void }) {
  const [d, setD] = useState({ name: project.name, niche: project.niche ?? '', color: project.color, format: project.format, channel: project.channel?.handle ?? project.channelId ?? '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setD({ name: project.name, niche: project.niche ?? '', color: project.color, format: project.format, channel: project.channel?.handle ?? project.channelId ?? '' });
  }, [open]);
  async function save() {
    setBusy(true);
    try {
      const original = project.channel?.handle ?? project.channelId ?? '';
      await api(`/api/projects/${project.id}`, { method: 'PUT', body: { name: d.name, niche: d.niche, color: d.color, format: d.format, ...(d.channel !== original ? { channel: d.channel || null } : {}) } });
      toast.success('Proyecto guardado');
      onSaved();
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!confirm(`¿Borrar el proyecto «${project.name}» y todas sus tarjetas del Kanban? Los paneles se conservan. No se puede deshacer.`)) return;
    await api(`/api/projects/${project.id}`, { method: 'DELETE' });
    location.href = '/projects';
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ajustes del proyecto</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nombre</Label>
            <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Canal de YouTube</Label>
            <Input value={d.channel} onChange={(e) => setD({ ...d, channel: e.target.value })} placeholder="@tucanal (vacío = sin canal)" />
          </div>
          <div className="space-y-1.5">
            <Label>¿De qué va?</Label>
            <Textarea rows={3} value={d.niche} onChange={(e) => setD({ ...d, niche: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <ToggleGroup type="single" variant="outline" size="sm" value={d.format} onValueChange={(v) => v && setD({ ...d, format: v as any })}>
              <ToggleGroupItem value="long">Largos</ToggleGroupItem>
              <ToggleGroupItem value="shorts">Shorts</ToggleGroupItem>
              <ToggleGroupItem value="both">Ambos</ToggleGroupItem>
            </ToggleGroup>
            <div className="flex gap-1.5">
              {PROJECT_COLORS.map((c) => (
                <button key={c} onClick={() => setD({ ...d, color: c })} className={cn('size-6 rounded-full ring-offset-2 ring-offset-background', d.color === c && 'ring-2 ring-foreground')} style={{ background: c }} />
              ))}
            </div>
          </div>
          <div className="flex justify-between border-t pt-4">
            <Button variant="ghost" className="text-bad" onClick={remove}>
              <Trash2 className="size-4" /> Borrar proyecto
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />} Guardar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProjectBoards({ project, boards, reload }: { project: Project; boards: BoardRow[]; reload: () => void }) {
  const [all, setAll] = useState<(BoardRow & { projectId?: string })[]>([]);
  useEffect(() => {
    api<(BoardRow & { projectId?: string })[]>('/api/boards', { silent: true }).then(setAll).catch(() => {});
  }, [boards.length]);
  const free = all.filter((b) => !b.projectId);

  async function empty() {
    const b = await api<{ id: string }>('/api/boards', { body: { name: `${project.name} · competencia`, projectId: project.id } });
    location.href = `/boards/${b.id}`;
  }
  async function link(id: string) {
    await api(`/api/boards/${id}`, { method: 'PUT', body: { projectId: project.id } });
    toast.success('Panel vinculado al proyecto');
    reload();
  }
  async function unlink(id: string) {
    await api(`/api/boards/${id}`, { method: 'PUT', body: { projectId: '' } });
    reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild>
          <a href={`/boards/new?project=${project.id}`}>
            <Sparkles className="size-4" /> Panel desde una idea
          </a>
        </Button>
        <Button variant="secondary" onClick={empty}>
          <Plus className="size-4" /> Panel vacío
        </Button>
        {free.length > 0 && (
          <Select onValueChange={link}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Vincular un panel existente…" />
            </SelectTrigger>
            <SelectContent>
              {free.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {boards.length === 0 ? (
        <Empty icon={<SquareKanban className="size-8" />} title="Sin paneles en este proyecto">
          Crea un panel de competencia desde una idea: se rellena con el nicho del proyecto. Desde cualquier panel puedes mandar ideas a este Kanban.
        </Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((b) => (
            <div key={b.id} className="group relative rounded-xl border bg-card p-4 transition-colors hover:border-foreground/25">
              <a href={`/boards/${b.id}`} className="absolute inset-0" aria-label={b.name} />
              <div className="font-medium">{b.name}</div>
              <div className="text-xs text-muted-foreground">
                {b.channels} canales · {b.ideas} ideas · editado {ago(b.updatedAt)}
              </div>
              <Button size="xs" variant="ghost" className="relative z-10 mt-2 opacity-0 group-hover:opacity-100" onClick={() => unlink(b.id)}>
                Quitar del proyecto
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ThumbnailStyles({ project, items, onChange, hasBoards }: { project: Project; items: ContentItem[]; onChange: (p: Partial<Project>) => void; hasBoards: boolean }) {
  const [adding, setAdding] = useState(false);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = project.thumbnailStyles;

  async function saveStyles(list: ThumbnailStyle[]) {
    const p = await api<Project>(`/api/projects/${project.id}`, { method: 'PUT', body: { thumbnailStyles: list } });
    onChange({ thumbnailStyles: p.thumbnailStyles });
  }
  async function importFromBoards() {
    setBusy(true);
    try {
      const p = await api<Project>(`/api/projects/${project.id}/styles`, { body: {} });
      const added = p.thumbnailStyles.length - styles.length;
      onChange({ thumbnailStyles: p.thumbnailStyles });
      toast.success(added ? `${added} estilos importados de tus paneles` : 'No hay estilos nuevos en los paneles');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={importFromBoards} disabled={busy || !hasBoards} title={hasBoards ? '' : 'Crea antes un panel en este proyecto'}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} Importar de los paneles
        </Button>
        <Button variant="ghost" onClick={() => setAdding(!adding)}>
          <Plus className="size-4" /> Añadir estilo
        </Button>
        <span className="text-xs text-muted-foreground">Los estilos se pueden asignar a cada vídeo del Kanban.</span>
      </div>
      {adding && (
        <div className="flex flex-wrap gap-2 rounded-xl border p-3">
          <Input className="w-56" placeholder="Nombre del estilo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Input className="min-w-64 flex-1" placeholder="Cómo es (composición, texto, colores…)" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          <Button
            disabled={!nombre.trim()}
            onClick={async () => {
              await saveStyles([...styles, { nombre: nombre.trim(), descripcion }]);
              setNombre('');
              setDescripcion('');
              setAdding(false);
            }}
          >
            Guardar
          </Button>
        </div>
      )}
      {styles.length === 0 ? (
        <Empty icon={<Palette className="size-8" />} title="Sin estilos de miniatura">
          Impórtalos de las fórmulas que Claude saca en tus paneles de competencia, o añade los tuyos.
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {styles.map((st, i) => {
            const uses = items.filter((it) => it.formula === st.nombre).length;
            return (
              <div key={st.nombre + i} className="group space-y-3 rounded-xl border bg-card p-4" style={{ borderTop: '3px solid #9085e9' }}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">{st.nombre}</div>
                    <div className="text-xs text-muted-foreground">{uses ? `${uses} vídeo(s) lo usan` : 'Sin usar todavía'}</div>
                  </div>
                  <Button size="icon-xs" variant="ghost" className="opacity-0 group-hover:opacity-100" onClick={() => saveStyles(styles.filter((_, j) => j !== i))}>
                    <Trash2 className="size-3" />
                  </Button>
                </div>
                {st.descripcion && <p className="text-sm text-muted-foreground">{st.descripcion}</p>}
                {st.elementos?.length ? (
                  <ul className="list-disc space-y-0.5 pl-4 text-xs text-foreground/85">
                    {st.elementos.map((e, j) => (
                      <li key={j}>{e}</li>
                    ))}
                  </ul>
                ) : null}
                {(st.texto || st.colores) && (
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    {st.texto && (
                      <div className="rounded-lg bg-muted/60 p-2">
                        <b className="text-foreground/80">Texto</b>
                        <div className="text-muted-foreground">{st.texto}</div>
                      </div>
                    )}
                    {st.colores && (
                      <div className="rounded-lg bg-muted/60 p-2">
                        <b className="text-foreground/80">Colores</b>
                        <div className="text-muted-foreground">{st.colores}</div>
                      </div>
                    )}
                  </div>
                )}
                {st.examples?.length ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {st.examples.slice(0, 4).map((t) => (
                      <button key={t.id} type="button" onClick={() => openVideo(t.id)} title={t.title}>
                        <img src={t.thumbnail} alt="" className="aspect-video w-full rounded object-cover" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
