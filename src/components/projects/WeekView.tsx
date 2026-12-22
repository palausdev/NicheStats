import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ContentItem } from '@/lib/types';
import { CONTENT_COLUMNS } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { isoDay, stageOf } from './content';
import { ItemCard, moveItem } from './Kanban';

function mondayOf(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/**
 * Calendario semanal: arrastra tarjetas a un día para programarlas.
 * Usa consultas de contenedor: 7 columnas cuando hay sitio, y si no, los días en lista (nunca columnas estrechas).
 */
export default function WeekView({ items, setItems }: { items: ContentItem[]; setItems: (f: (x: ContentItem[]) => ContentItem[]) => void }) {
  const [start, setStart] = useState(() => mondayOf(new Date()));
  const [over, setOver] = useState<string | null>(null);
  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        return d;
      }),
    [start],
  );
  const today = isoDay(new Date());
  const weekKeys = new Set(days.map(isoDay));
  const inWeek = items.filter((i) => i.scheduledAt && weekKeys.has(i.scheduledAt) && i.status !== 'descartado');
  const unscheduled = items
    .filter((i) => !i.scheduledAt && i.status !== 'subido' && i.status !== 'descartado')
    .sort((a, b) => CONTENT_COLUMNS.findIndex((c) => c.key === b.status) - CONTENT_COLUMNS.findIndex((c) => c.key === a.status));

  function drop(e: React.DragEvent, date: string | null) {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/item');
    if (!id) return;
    setItems((all) => all.map((i) => (i.id === id ? { ...i, scheduledAt: date ?? undefined } : i)));
    moveItem(id, { scheduledAt: date });
  }
  const zone = (key: string, date: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(key);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(null);
    },
    onDrop: (e: React.DragEvent) => drop(e, date),
  });

  const shift = (n: number) => {
    const d = new Date(start);
    d.setDate(d.getDate() + n * 7);
    setStart(d);
  };
  const label = `${days[0].toLocaleDateString('es', { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const byStatus = CONTENT_COLUMNS.map((c) => ({ ...c, n: inWeek.filter((i) => i.status === c.key).length })).filter((c) => c.n);

  return (
    <div className="@container">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="icon-sm" variant="outline" onClick={() => shift(-1)} aria-label="Semana anterior">
          <ChevronLeft className="size-4" />
        </Button>
        <Button size="sm" variant="outline" onClick={() => setStart(mondayOf(new Date()))}>
          Hoy
        </Button>
        <Button size="icon-sm" variant="outline" onClick={() => shift(1)} aria-label="Semana siguiente">
          <ChevronRight className="size-4" />
        </Button>
        <span className="font-semibold">{label}</span>
        <span className="ml-auto flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {inWeek.length === 1 ? '1 vídeo esta semana' : `${inWeek.length} vídeos esta semana`}
          {byStatus.map((c) => (
            <span key={c.key} className="flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ background: c.color }} /> {c.label} {c.n}
            </span>
          ))}
        </span>
      </div>
      <div className="flex flex-col gap-4 @7xl:flex-row">
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 @2xl:grid-cols-2 @4xl:grid-cols-4 @5xl:grid-cols-7">
          {days.map((d) => {
            const k = isoDay(d);
            const list = inWeek.filter((i) => i.scheduledAt === k);
            return (
              <div
                key={k}
                {...zone(k, k)}
                className={cn('flex flex-col rounded-2xl bg-muted/50 transition-colors @5xl:min-h-72', over === k && 'bg-muted ring-2 ring-foreground/15', k === today && 'ring-2 ring-info/50')}
              >
                <div className={cn('flex items-baseline gap-2 px-3 pt-2.5 pb-1.5 text-xs @5xl:flex-col @5xl:gap-0', k === today ? 'text-info' : 'text-muted-foreground')}>
                  <span className="capitalize">{d.toLocaleDateString('es', { weekday: 'long' })}</span>
                  <span className={cn('text-base font-semibold', k === today ? 'text-info' : 'text-foreground')}>{d.getDate()}</span>
                </div>
                <div className="flex min-h-10 flex-1 flex-col gap-2 px-2 pb-2">
                  {list.map((i) => (
                    <ItemCard key={i.id} item={i} showStage={stageOf(i.status)} dense />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div {...zone('none', null)} className={cn('rounded-2xl bg-muted/50 transition-colors @7xl:w-64 @7xl:shrink-0', over === 'none' && 'bg-muted ring-2 ring-foreground/15')}>
          <div className="px-3 pt-2.5 pb-1.5">
            <div className="text-sm font-semibold">Sin fecha</div>
            <div className="text-xs text-muted-foreground">Arrástralos a un día para programarlos</div>
          </div>
          <div className="grid max-h-[600px] grid-cols-1 gap-2 overflow-y-auto px-2 pb-2 @2xl:grid-cols-2 @5xl:grid-cols-4 @7xl:grid-cols-1">
            {unscheduled.length === 0 && <p className="p-2 text-xs text-muted-foreground">Todo está programado.</p>}
            {unscheduled.map((i) => (
              <ItemCard key={i.id} item={i} showStage={stageOf(i.status)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
