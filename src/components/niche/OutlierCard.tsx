import type { ReactNode } from 'react';
import { duration, mult, ytVideo } from '@/lib/format';
import { openVideo } from '@/lib/video';

export interface OutlierLike {
  id: string;
  title: string;
  thumbnail: string;
  duration?: number;
  isShort?: boolean;
  views: number;
}

/** Tarjeta mínima de un vídeo outlier: miniatura con el ×, título y dos líneas de datos. */
export default function OutlierCard({ v, ratio, meta, actions }: { v: OutlierLike; ratio?: number; meta: ReactNode; actions?: ReactNode }) {
  return (
    <article className="group flex min-w-0 flex-col gap-2">
      <div className="relative">
        <button type="button" title="Ver estadísticas del vídeo" onClick={() => openVideo(v.id)} className="relative block aspect-video w-full overflow-hidden rounded-xl bg-muted">
          <img src={v.thumbnail} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
          {ratio != null && <span className={`absolute top-2 left-2 rounded-md px-2 py-px text-xs font-semibold text-white tabular-nums ${ratio >= 2 ? 'bg-[#d95926]' : 'bg-black/70'}`}>{mult(ratio)}</span>}
          <span className="absolute right-2 bottom-2 flex gap-1">
            {v.isShort && <span className="rounded bg-[#d55181] px-1.5 text-[11px] font-semibold text-white">Short</span>}
            {v.duration ? <span className="rounded bg-black/75 px-1.5 text-[11px] font-medium text-white tabular-nums">{duration(v.duration)}</span> : null}
          </span>
        </button>
        {actions && <span className="dark absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">{actions}</span>}
      </div>
      <a href={ytVideo(v.id)} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm leading-snug font-medium hover:underline">
        {v.title}
      </a>
      <div className="text-xs leading-relaxed text-muted-foreground">{meta}</div>
    </article>
  );
}

