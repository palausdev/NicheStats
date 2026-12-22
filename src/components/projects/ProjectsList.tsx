import { useEffect, useState } from 'react';
import { CalendarDays, FolderKanban, Loader2, Plus, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import type { Project, ProjectSummary } from '@/lib/types';
import { CONTENT_COLUMNS } from '@/lib/types';
import { ago, num } from '@/lib/format';
import { DateChip, stageOf } from './content';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ChannelAvatar, Empty, Loading, PageHeader } from '@/components/app/shared';

export const PROJECT_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#9085e9', '#e66767'];

export const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' });

export default function ProjectsList() {
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    api<ProjectSummary[]>('/api/projects').then(setList).catch(() => setList([]));
  }, []);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Proyectos" description="Un proyecto por canal, con todo el contenido que vas a publicar.">
        <Button data-tour="projects-new" onClick={() => setOpen(true)}>
          <Plus className="size-4" /> Nuevo proyecto
        </Button>
      </PageHeader>
      {list === null && <Loading />}
      {list?.length === 0 && (
        <Empty icon={<FolderKanban className="size-8" />} title="Aún no tienes proyectos">
          Crea uno por cada canal (coches, historia…). Vincula el canal de YouTube para seguir sus estadísticas y organiza tus vídeos por etapas.
        </Empty>
      )}
      <div className="flex flex-col gap-3">
        {list?.map((p) => <ProjectCard key={p.id} p={p} />)}
      </div>
      <NewProjectDialog open={open} onOpenChange={setOpen} onCreated={(p) => (location.href = `/projects/${p.id}`)} />
    </div>
  );
}

function ProjectAvatar({ p, size = 48 }: { p: ProjectSummary; size?: number }) {
  const ring = { boxShadow: `0 0 0 3px ${p.color}40` };
  return p.channel ? (
    <span className="shrink-0 rounded-full" style={ring}>
      <ChannelAvatar src={p.channel.thumbnail} name={p.channel.title} px={size} className="size-12" />
    </span>
  ) : (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-semibold text-white" style={{ background: p.color, ...ring }}>
      {p.name[0]?.toUpperCase()}
    </span>
  );
}

function ProjectCard({ p }: { p: ProjectSummary }) {
  const total = CONTENT_COLUMNS.reduce((a, c) => a + (p.counts[c.key] ?? 0), 0);
  const meta = [
    p.channel ? p.channel.handle ?? p.channel.title : 'Sin canal vinculado',
    p.channel && `${num(p.channel.subscribers)} suscriptores`,
    total === 0 ? 'sin contenido todavía' : p.lastVideoAt && `último vídeo ${ago(p.lastVideoAt)}`,
  ].filter(Boolean);

  if (total === 0)
    return (
      <a href={`/projects/${p.id}`} className="flex flex-wrap items-center gap-3.5 rounded-2xl border bg-card px-6 py-5 transition-colors hover:border-foreground/25">
        <ProjectAvatar p={p} />
        <span className="flex min-w-48 flex-1 flex-col">
          <span className="text-[17px] font-semibold">{p.name}</span>
          <span className="text-[13px] text-muted-foreground">{meta.join(' · ')}</span>
        </span>
        <span
          role="button"
          onClick={(e) => {
            e.preventDefault();
            location.href = `/projects/${p.id}?ideas=1`;
          }}
          className="flex h-9 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium hover:bg-muted"
        >
          <Sparkles className="size-4 text-violet" /> Generar ideas con IA
        </span>
      </a>
    );

  const next = p.nextScheduled;
  return (
    <a href={`/projects/${p.id}`} className="flex flex-col gap-[18px] rounded-2xl border bg-card px-6 py-5 transition-colors hover:border-foreground/25">
      <span className="flex flex-wrap items-center gap-3.5">
        <ProjectAvatar p={p} />
        <span className="flex min-w-48 flex-1 flex-col">
          <span className="text-[17px] font-semibold">{p.name}</span>
          <span className="text-[13px] text-muted-foreground">{meta.join(' · ')}</span>
        </span>
        {p.overdue > 0 && <span className="rounded-full bg-warn/15 px-2.5 py-1 text-xs font-medium text-warn">{p.overdue} con la fecha pasada</span>}
      </span>
      <span className="grid grid-cols-5 gap-2">
        {CONTENT_COLUMNS.map((c) => {
          const n = p.counts[c.key] ?? 0;
          return (
            <span key={c.key} className="flex min-w-0 flex-col gap-1.5">
              <span className="h-1 rounded-full" style={{ background: n ? c.color : 'var(--muted)' }} />
              <span className="flex justify-between gap-1 text-xs text-muted-foreground">
                <span className="truncate">{c.label}</span>
                <b className="font-semibold text-foreground">{n}</b>
              </span>
            </span>
          );
        })}
      </span>
      <span className="flex items-center gap-3 border-t pt-4 text-sm">
        {next ? (
          <>
            <DateChip item={next} />
            <span className="min-w-0 flex-1 truncate">{next.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{stageOf(next.status).label}</span>
          </>
        ) : (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <CalendarDays className="size-4" /> Nada programado
          </span>
        )}
      </span>
    </a>
  );
}

export function NewProjectDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (p: Project) => void }) {
  const [name, setName] = useState('');
  const [channel, setChannel] = useState('');
  const [niche, setNiche] = useState('');
  const [format, setFormat] = useState<'long' | 'shorts' | 'both'>('long');
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      onCreated(await api<Project>('/api/projects', { body: { name, channel, niche, format, color } }));
    } catch {
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nuevo proyecto</DialogTitle>
          <DialogDescription>Un proyecto por canal. Si el canal ya existe, vincúlalo para seguir sus estadísticas y vídeos nuevos.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="pc">Canal de YouTube (opcional)</Label>
            <Input id="pc" placeholder="@tucanal o https://youtube.com/@tucanal" value={channel} onChange={(e) => setChannel(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pn">Nombre</Label>
            <Input id="pn" placeholder={channel ? 'Si lo dejas vacío, se usa el del canal' : 'Ej.: Canal de coches'} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pd">¿De qué va?</Label>
            <Textarea id="pd" rows={3} placeholder="Ej.: Historia de coches clásicos y sus fabricantes, faceless, con voz en off y material de archivo." value={niche} onChange={(e) => setNiche(e.target.value)} />
            <p className="text-xs text-muted-foreground">La IA lo usa para proponer ideas y crear paneles de competencia.</p>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <Label>Formato</Label>
              <ToggleGroup type="single" variant="outline" size="sm" value={format} onValueChange={(v) => v && setFormat(v as any)}>
                <ToggleGroupItem value="long">Largos</ToggleGroupItem>
                <ToggleGroupItem value="shorts">Shorts</ToggleGroupItem>
                <ToggleGroupItem value="both">Ambos</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div className="space-y-1.5">
              <Label>Color</Label>
              <div className="flex gap-1.5">
                {PROJECT_COLORS.map((c) => (
                  <button key={c} onClick={() => setColor(c)} className={cn('size-6 rounded-full ring-offset-2 ring-offset-background', color === c && 'ring-2 ring-foreground')} style={{ background: c }} />
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end border-t pt-4">
            <Button onClick={create} disabled={busy || (!name.trim() && !channel.trim())}>
              {busy && <Loader2 className="size-4 animate-spin" />} Crear proyecto
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
