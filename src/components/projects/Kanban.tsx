import { useRef, useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import type { ContentItem, ContentStatus, Project } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateChip, FormatTag, videoUrl } from './content';

/** Posición entre dos vecinos (para ordenar sin renumerar toda la columna). */
export function between(prev?: number, next?: number) {
  if (prev == null && next == null) return 1000;
  if (prev == null) return next! - 1000;
  if (next == null) return prev + 1000;
  return (prev + next) / 2;
}

export async function moveItem(id: string, patch: { status?: ContentStatus; position?: number; scheduledAt?: string | null }) {
  await api('/api/items/move', { body: { moves: [{ id, ...patch }] }, silent: true });
}

export function dragProps(item: ContentItem) {
  return {
    draggable: true,
    'data-id': item.id,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData('text/item', item.id);
      e.dataTransfer.effectAllowed = 'move';
      (e.currentTarget as HTMLElement).style.opacity = '0.4';
    },
    onDragEnd: (e: React.DragEvent) => ((e.currentTarget as HTMLElement).style.opacity = '1'),
  };
}

/** Tarjeta mínima: título, fecha y formato. Un clic abre su espacio de trabajo. */
export function ItemCard({ item, showStage, dense }: { item: ContentItem; showStage?: { label: string; color: string }; dense?: boolean }) {
  return (
    <a
      href={videoUrl(item)}
      {...dragProps(item)}
      className={cn('block cursor-grab space-y-2.5 rounded-xl border bg-card text-left', dense ? 'p-2.5' : 'p-3', ' shadow-xs transition-colors hover:border-foreground/25 active:cursor-grabbing')}
      style={showStage ? { borderLeft: `3px solid ${showStage.color}` } : undefined}
    >
      <div className={cn('font-medium leading-snug', dense ? 'line-clamp-4 text-[13px]' : 'line-clamp-3 text-sm')}>{item.title}</div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <DateChip item={item} />
        <FormatTag format={item.format} />
        <span className="ml-auto flex items-center gap-1.5 text-muted-foreground">
          {item.source === 'ai' && <Sparkles className="size-3.5 text-warn" aria-label="Idea de la IA" />}
        </span>
      </div>
    </a>
  );
}

/** Añadir una tarjeta escribiendo el título (al final de una columna o grupo). */
export function QuickAdd({ project, status, onAdded, className, label = 'Añadir' }: { project: Project; status: ContentStatus; onAdded: (i: ContentItem) => void; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  async function add() {
    const t = title.trim();
    if (!t) return;
    setTitle('');
    const [it] = await api<ContentItem[]>(`/api/projects/${project.id}/items`, { body: { title: t, status, format: project.format === 'shorts' ? 'short' : 'long' } });
    onAdded(it);
  }
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn('flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground', className)}>
        <Plus className="size-4" /> {label}
      </button>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      className={cn('flex gap-1', className)}
    >
      <Input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => !title.trim() && setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        placeholder="Título del vídeo…"
        className="h-8 bg-background"
      />
      <Button type="submit" size="icon-sm" variant="secondary" disabled={!title.trim()}>
        <Plus className="size-4" />
      </Button>
    </form>
  );
}

export default function Kanban({
  project,
  items,
  columns,
  setItems,
}: {
  project: Project;
  items: ContentItem[];
  columns: { key: ContentStatus; label: string; color: string }[];
  setItems: (f: (x: ContentItem[]) => ContentItem[]) => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  const cols = useRef<Record<string, HTMLDivElement | null>>({});

  function onDrop(e: React.DragEvent, status: ContentStatus) {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/item');
    if (!id) return;
    const colItems = items.filter((i) => i.status === status && i.id !== id).sort((a, b) => a.position - b.position);
    // Insertar antes de la primera tarjeta cuyo centro queda por debajo del puntero
    const els = [...(cols.current[status]?.querySelectorAll<HTMLElement>('[data-id]') ?? [])].filter((el) => el.dataset.id !== id);
    let idx = els.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    if (idx < 0) idx = colItems.length;
    const position = between(colItems[idx - 1]?.position, colItems[idx]?.position);
    setItems((all) => all.map((i) => (i.id === id ? { ...i, status, position } : i)));
    moveItem(id, { status, position });
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {columns.map((c) => {
        const list = items.filter((i) => i.status === c.key).sort((a, b) => a.position - b.position);
        return (
          <div
            key={c.key}
            ref={(el) => {
              cols.current[c.key] = el;
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(c.key);
            }}
            onDragLeave={(e) => {
              if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(null);
            }}
            onDrop={(e) => onDrop(e, c.key)}
            className={cn('flex w-64 shrink-0 flex-col rounded-2xl bg-muted/50 transition-colors xl:w-auto xl:min-w-48 xl:flex-1', over === c.key && 'bg-muted ring-2 ring-foreground/15')}
          >
            <div className="flex items-center gap-2 px-3 pt-3 pb-2">
              <span className="size-2 rounded-full" style={{ background: c.color }} />
              <span className="text-sm font-semibold">{c.label}</span>
              <span className="text-xs text-muted-foreground">{list.length}</span>
            </div>
            <div className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-2">
              {list.map((i) => (
                <ItemCard key={i.id} item={i} />
              ))}
              {list.length === 0 && <div className="flex h-16 items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground">Arrastra aquí</div>}
              {c.key !== 'descartado' && <QuickAdd project={project} status={c.key} onAdded={(it) => setItems((all) => [...all, it])} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}
