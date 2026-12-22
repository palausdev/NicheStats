// Utilidades compartidas del contenido de un proyecto: fechas, etapas y siguiente paso.
import type { ContentItem, ContentStatus } from '@/lib/types';
import { CONTENT_COLUMNS } from '@/lib/types';
import { cn } from '@/lib/utils';

export const DISCARDED = { key: 'descartado' as const, label: 'Descartadas', color: '#d03b3b' };
export const STAGES = CONTENT_COLUMNS;
export const stageOf = (k: ContentStatus) => CONTENT_COLUMNS.find((c) => c.key === k) ?? DISCARDED;

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayIso = () => isoDay(new Date());

const DAY = 86400_000;
const parse = (d: string) => new Date(d + 'T12:00:00');

export type DateKind = 'late' | 'today' | 'soon' | 'calm' | 'done';
export function dateKind(item: Pick<ContentItem, 'scheduledAt' | 'status'>): DateKind | null {
  if (!item.scheduledAt) return null;
  if (item.status === 'subido' || item.status === 'descartado') return 'done';
  const t = todayIso();
  if (item.scheduledAt < t) return 'late';
  if (item.scheduledAt === t) return 'today';
  return +parse(item.scheduledAt) - +parse(t) <= 6 * DAY ? 'soon' : 'calm';
}

/** «Hoy», «Mañana», «Ayer» o «vie 4 dic». */
export function dayLabel(d: string) {
  const diff = Math.round((+parse(d) - +parse(todayIso())) / DAY);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  if (diff === -1) return 'Ayer';
  return parse(d)
    .toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(/\./g, '')
    .replace(',', '');
}

const CHIP: Record<DateKind, string> = {
  late: 'bg-hot/15 text-hot',
  today: 'bg-info/15 text-info',
  soon: 'bg-muted text-foreground/80',
  calm: 'bg-muted text-muted-foreground',
  done: 'bg-good/15 text-good',
};

export function DateChip({ item, className }: { item: Pick<ContentItem, 'scheduledAt' | 'status'>; className?: string }) {
  const k = dateKind(item);
  if (!k || !item.scheduledAt) return null;
  return (
    <span className={cn('inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-md px-1.5 text-[11px] font-medium', CHIP[k], className)} title={k === 'late' ? 'La fecha prevista ya ha pasado' : undefined}>
      {dayLabel(item.scheduledAt)}
    </span>
  );
}

export function FormatTag({ format, className }: { format: ContentItem['format']; className?: string }) {
  return <span className={cn('shrink-0 text-[11px] font-medium', format === 'short' ? 'text-pink' : 'text-muted-foreground', className)}>{format === 'short' ? 'Short' : 'Largo'}</span>;
}

/** Lo siguiente que toca hacer con un vídeo según su etapa. */
export function nextStep(item: ContentItem): { title: string; text: string; cta: string; action: 'write' | 'edit' | 'ready' | 'publish' | 'stats' | 'restore' } {
  const late = dateKind(item) === 'late';
  const today = dateKind(item) === 'today';
  const when = late ? 'La fecha prevista ya ha pasado' : today ? 'Está programado para hoy' : item.scheduledAt ? `Previsto para el ${dayLabel(item.scheduledAt)}` : 'Aún no tiene fecha';
  switch (item.status) {
    case 'idea':
      return { title: 'Aprobar la idea', text: `${when}. Cuando la tengas clara, pásala a Guion.`, cta: 'Pasar a Guion', action: 'write' };
    case 'guion':
      return { title: 'Escribir el guion', text: `${when}. Cuando lo tengas listo, pásalo a Edición.`, cta: 'Pasar a Edición', action: 'edit' };
    case 'edicion':
      return { title: 'Editar el vídeo', text: 'Marca Preparado cuando tengas el vídeo y la miniatura.', cta: 'Marcar preparado', action: 'ready' };
    case 'preparado':
      return { title: 'Publicar en YouTube', text: 'Al publicarlo, la app lo detecta en tu canal y te propone pasarlo a Subido.', cta: 'Ya está publicado', action: 'publish' };
    case 'subido':
      return { title: 'Publicado', text: 'Mira cómo va en su ficha: vistas por día, cambios y comentarios.', cta: 'Ver estadísticas', action: 'stats' };
    default:
      return { title: 'Descartado', text: 'Este vídeo está descartado. Puedes recuperarlo como idea.', cta: 'Recuperar como idea', action: 'restore' };
  }
}

/** Texto corto del botón «siguiente paso» en la lista. */
export function nextShort(item: ContentItem) {
  if (item.status === 'idea') return 'Pasar a Guion';
  if (item.status === 'guion') return 'Pasar a Edición';
  if (item.status === 'edicion') return 'Marcar preparado';
  if (item.status === 'preparado') return 'Ya publicado';
  if (item.status === 'subido') return item.publishedVideoId ? 'Ver ficha' : null;
  return null;
}

export const videoUrl = (item: Pick<ContentItem, 'projectId' | 'id'>) => `/projects/${item.projectId}/video/${item.id}`;
