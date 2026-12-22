import { useState } from 'react';
import { ChevronRight, Sparkles } from 'lucide-react';
import type { ContentItem, ContentStatus, Project } from '@/lib/types';
import { cn } from '@/lib/utils';
import { openVideo } from '@/lib/video';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DateChip, DISCARDED, FormatTag, nextShort, STAGES, videoUrl } from './content';
import { between, dragProps, moveItem, QuickAdd } from './Kanban';

const COLLAPSED_KEY = 'nf-list-collapsed';

/** Lista agrupada por etapa (como el backlog de Jira): cada grupo se pliega y las filas se arrastran entre grupos. */
export default function ContentList({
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
  const [collapsed, setCollapsed] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]');
    } catch {
      return [];
    }
  });
  const [over, setOver] = useState<string | null>(null);

  function toggle(k: string) {
    const next = collapsed.includes(k) ? collapsed.filter((x) => x !== k) : [...collapsed, k];
    setCollapsed(next);
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
  }

  function setStatus(item: ContentItem, status: ContentStatus) {
    if (status === item.status) return;
    const last = items.filter((i) => i.status === status).sort((a, b) => a.position - b.position).at(-1);
    const position = between(last?.position);
    setItems((all) => all.map((i) => (i.id === item.id ? { ...i, status, position } : i)));
    moveItem(item.id, { status, position });
  }

  function onDrop(e: React.DragEvent, status: ContentStatus) {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/item');
    const it = items.find((i) => i.id === id);
    if (!it) return;
    // Dentro del mismo grupo: reordenar según la fila bajo el puntero
    const rows = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-id]')].filter((el) => el.dataset.id !== id);
    const group = items.filter((i) => i.status === status && i.id !== id).sort((a, b) => a.position - b.position);
    let idx = rows.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    if (idx < 0) idx = group.length;
    const position = between(group[idx - 1]?.position, group[idx]?.position);
    setItems((all) => all.map((i) => (i.id === id ? { ...i, status, position } : i)));
    moveItem(id, { status, position });
  }

  async function next(item: ContentItem) {
    if (item.status === 'idea') return setStatus(item, 'guion');
    if (item.status === 'guion') return setStatus(item, 'edicion');
    if (item.status === 'edicion') return setStatus(item, 'preparado');
    if (item.status === 'subido' && item.publishedVideoId) return openVideo(item.publishedVideoId);
    location.href = videoUrl(item) + '?publicar=1';
  }

  return (
    <div className="@container space-y-3">
      {columns.map((c) => {
        const list = items.filter((i) => i.status === c.key).sort((a, b) => a.position - b.position);
        const closed = collapsed.includes(c.key);
        return (
          <section
            key={c.key}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(c.key);
            }}
            onDragLeave={(e) => {
              if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(null);
            }}
            onDrop={(e) => onDrop(e, c.key)}
            className={cn('rounded-2xl border bg-card transition-colors', over === c.key && 'ring-2 ring-foreground/15')}
          >
            <button type="button" onClick={() => toggle(c.key)} className="flex w-full items-center gap-2 px-4 py-3 text-left">
              <ChevronRight className={cn('size-4 text-muted-foreground transition-transform', !closed && 'rotate-90')} />
              <span className="size-2 rounded-full" style={{ background: c.color }} />
              <span className="text-sm font-semibold">{c.label}</span>
              <span className="text-xs text-muted-foreground">{list.length}</span>
              {closed && list.some((i) => i.scheduledAt && i.status !== 'subido') && <span className="ml-auto text-xs text-muted-foreground">Pulsa para ver las {list.length}</span>}
            </button>
            {!closed && (
              <div className="border-t">
                {list.length === 0 && <div className="px-4 py-3 text-sm text-muted-foreground">Nada en {c.label.toLowerCase()}. Arrastra aquí una fila.</div>}
                {list.map((i) => (
                  <Row key={i.id} item={i} onStatus={(s) => setStatus(i, s)} onNext={() => next(i)} />
                ))}
                {c.key !== 'descartado' && (
                  <div className="px-2 py-1.5">
                    <QuickAdd project={project} status={c.key} label="Crear" onAdded={(it) => setItems((all) => [...all, it])} className="max-w-xl" />
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Row({ item, onStatus, onNext }: { item: ContentItem; onStatus: (s: ContentStatus) => void; onNext: () => void }) {
  const cta = nextShort(item);
  return (
    <div {...dragProps(item)} className="group flex cursor-grab items-center gap-x-3 gap-y-1.5 border-b px-4 py-2 last:border-b-0 hover:bg-muted/40 active:cursor-grabbing @max-3xl:flex-wrap">
      <a href={videoUrl(item)} draggable={false} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline @max-3xl:basis-full @max-3xl:whitespace-normal">
        {item.title}
      </a>
      <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
        {item.source === 'ai' && <Sparkles className="size-3.5 text-warn" aria-label="Idea de la IA" />}
      </span>
      <span className="w-24 shrink-0 text-right @max-3xl:w-20 @max-3xl:text-left">
        <DateChip item={item} />
      </span>
      <FormatTag format={item.format} className="w-10" />
      <Select value={item.status} onValueChange={(v) => onStatus(v as ContentStatus)}>
        <SelectTrigger size="sm" className="h-7 w-32 shrink-0 text-xs" onPointerDown={(e) => e.stopPropagation()}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[...STAGES, DISCARDED].map((c) => (
            <SelectItem key={c.key} value={c.key}>
              <span className="inline-block size-2 rounded-full" style={{ background: c.color }} />
              {c.key === 'descartado' ? 'Descartada' : c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="w-32 shrink-0 text-right @max-3xl:ml-auto @max-3xl:w-auto">
        {cta && (
          <Button size="xs" variant="outline" onClick={onNext}>
            {cta}
          </Button>
        )}
      </span>
    </div>
  );
}
