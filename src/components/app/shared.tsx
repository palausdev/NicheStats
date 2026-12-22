import { useState, type ReactNode } from 'react';
import { openVideo } from '@/lib/video';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ExternalLink, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ago, duration, mult, num, scoreTone, ytVideo } from '@/lib/format';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, className, accent }: { label: string; value: ReactNode; hint?: ReactNode; className?: string; accent?: boolean }) {
  return (
    <div className={cn('rounded-xl border bg-card p-4', className)}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn('mt-1 text-2xl font-semibold tabular-nums tracking-tight', accent && 'text-brand')}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function ScoreBadge({ score, className, label }: { score: number; className?: string; label?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset', scoreTone(score), className)}>
      {label}
      {mult(score)}
    </span>
  );
}

export function Hint({ children, content }: { children: ReactNode; content: ReactNode }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent className="max-w-xs">{content}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export interface VideoLike {
  id: string;
  title: string;
  thumbnail: string;
  views: number;
  publishedAt?: string;
  duration?: number;
  isShort?: boolean;
  channelTitle?: string;
}

export function VideoCard({
  v,
  score,
  scoreLabel,
  extra,
  actions,
  onClick,
}: {
  v: VideoLike;
  score?: number;
  scoreLabel?: string;
  extra?: ReactNode;
  actions?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div className="group overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/20">
      <button
        type="button"
        title="Ver estadísticas del vídeo"
        className="relative block aspect-video w-full overflow-hidden bg-muted"
        onClick={() => {
          onClick?.();
          openVideo(v.id);
        }}
      >
        <img src={v.thumbnail} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        {score != null && (
          <div className="absolute left-2 top-2">
            <ScoreBadge score={score} label={scoreLabel} className="dark bg-black/70 backdrop-blur" />
          </div>
        )}
        <div className="absolute bottom-2 right-2 flex gap-1">
          {v.isShort && <span className="rounded bg-[#d55181] px-1.5 py-0.5 text-[10px] font-semibold text-white">SHORT</span>}
          {v.duration ? <span className="rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">{duration(v.duration)}</span> : null}
        </div>
      </button>
      <div className="space-y-1.5 p-3">
        <a href={ytVideo(v.id)} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-medium leading-snug hover:underline">
          {v.title}
        </a>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {v.channelTitle && <span className="truncate">{v.channelTitle}</span>}
          <span className="tabular-nums text-foreground/90">{num(v.views)} vistas</span>
          {v.publishedAt && <span>{ago(v.publishedAt)}</span>}
        </div>
        {extra}
        {actions && <div className="flex gap-1 pt-1">{actions}</div>}
      </div>
    </div>
  );
}

export function Loading({ label = 'Cargando…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground', className)}>
      <Loader2 className="size-4 animate-spin" /> {label}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-16 text-center">
      {icon && <div className="mb-3 text-muted-foreground">{icon}</div>}
      <div className="font-medium">{title}</div>
      {children && <div className="mt-1 max-w-md text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-ai text-sm text-foreground/90">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}

export function ExtLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn('inline-flex items-center gap-1 hover:underline', className)}>
      {children}
      <ExternalLink className="size-3 opacity-60" />
    </a>
  );
}

/** Barra horizontal simple para comparar valores (0-100). */
export function Meter({ value, label, invert, hint }: { value: number; label: string; invert?: boolean; hint?: string }) {
  const good = invert ? 100 - value : value;
  const color = good >= 65 ? '#0ca30c' : good >= 40 ? '#c98500' : '#d03b3b';
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{value}/100</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${value}%`, background: color }} />
      </div>
      {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

/** Pide la foto de perfil al tamaño justo (YouTube las sirve a 800 px por defecto). */
export function sizedAvatar(url: string, px: number) {
  return url ? url.replace(/=s\d+(-|$)/, `=s${Math.min(800, Math.round(px * 2))}$1`) : url;
}

const AVATAR_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#9085e9'];

/** Foto de perfil del canal con respaldo: si no carga, muestra la inicial sobre un color fijo por canal. */
export function ChannelAvatar({ src, name, className, px = 40 }: { src?: string; name: string; className?: string; px?: number }) {
  const [failed, setFailed] = useState(false);
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  const color = AVATAR_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  if (!src || failed)
    return (
      <span className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white', className)} style={{ background: color, fontSize: px * 0.42 }} aria-hidden>
        {initial}
      </span>
    );
  return <img src={sizedAvatar(src, px)} alt="" referrerPolicy="no-referrer" loading="lazy" draggable={false} onError={() => setFailed(true)} className={cn('shrink-0 rounded-full bg-muted object-cover', className)} />;
}
