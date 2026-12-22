import { createContext, memo, useContext, useEffect, useRef, useState } from 'react';
import { Handle, NodeResizer, NodeToolbar, Position, useReactFlow, type NodeProps } from '@xyflow/react';
import { Ban, Clapperboard, Crown, ExternalLink, Gauge, Images, Lightbulb, LineChart, Loader2, Palette, RefreshCw, Rocket, Sparkles, SquareKanban, Stethoscope, Target, Users } from 'lucide-react';
import type { ChannelCardData } from '@/lib/types';
import { ago, mult, num, pct, ytVideo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ScoreBadge, ChannelAvatar, Markdown } from '@/components/app/shared';
import { openVideo } from '@/lib/video';

export interface BoardActions {
  spawnOutliers: (nodeId: string) => void;
  setTarget: (channelId: string) => void;
  refreshNode: (nodeId: string) => Promise<void>;
  discoverFrom: (nodeId: string) => void;
  sendIdeas: (nodeIds: string[]) => void;
}
export const BoardCtx = createContext<BoardActions | null>(null);
const useActions = () => useContext(BoardCtx)!;

const handles = (
  <>
    <Handle type="source" position={Position.Top} id="t" />
    <Handle type="source" position={Position.Right} id="r" />
    <Handle type="source" position={Position.Bottom} id="b" />
    <Handle type="source" position={Position.Left} id="l" />
  </>
);

function ToolbarBtn({ onClick, children, title }: { onClick: () => void; children: React.ReactNode; title: string }) {
  return (
    <button title={title} onClick={onClick} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-foreground/90 hover:bg-accent">
      {children}
    </button>
  );
}

// ---------- Canal
export const ChannelNode = memo(({ id, data, selected }: NodeProps) => {
  const d = data as unknown as ChannelCardData;
  const a = useActions();
  const [busy, setBusy] = useState(false);
  const target = d.role === 'target';
  const ref = d.role === 'reference';
  return (
    <>
      <NodeToolbar isVisible={selected} position={Position.Top} className="flex gap-0.5 rounded-lg border bg-popover p-1 shadow-xl">
        <ToolbarBtn title="Añadir sus outliers al panel" onClick={() => a.spawnOutliers(id)}>
          <Images className="size-3.5" /> Outliers
        </ToolbarBtn>
        <ToolbarBtn title="Buscar competidores de este canal" onClick={() => a.discoverFrom(id)}>
          <Users className="size-3.5" /> Competidores
        </ToolbarBtn>
        {!target && (
          <ToolbarBtn title="Marcar como canal objetivo" onClick={() => a.setTarget(d.channelId)}>
            <Crown className="size-3.5" /> Objetivo
          </ToolbarBtn>
        )}
        <ToolbarBtn
          title="Actualizar estadísticas"
          onClick={async () => {
            setBusy(true);
            await a.refreshNode(id).finally(() => setBusy(false));
          }}
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
        </ToolbarBtn>
        <ToolbarBtn title="Abrir análisis completo" onClick={() => window.open(`/channel?q=${d.channelId}`, '_blank')}>
          <LineChart className="size-3.5" />
        </ToolbarBtn>
      </NodeToolbar>
      {handles}
      <div
        className={cn(
          'w-[300px] rounded-xl border bg-card text-card-foreground shadow-lg transition-shadow',
          target || ref ? 'border-[#c98500] shadow-[#c98500]/10' : '',
          ref && 'border-2',
          selected && 'ring-2 ring-[#3987e5]',
        )}
      >
        <div className="flex items-center gap-3 p-3">
          <ChannelAvatar src={d.thumbnail} name={d.title} px={44} className="size-11" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold leading-tight">{d.title}</div>
            <div className="truncate text-xs text-muted-foreground">{d.handle}</div>
          </div>
          <span className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide', target || ref ? 'bg-[#c98500]/20 text-warn' : 'bg-muted text-muted-foreground')}>
            {target ? 'Objetivo' : ref ? 'Referente' : 'Competidor'}
          </span>
        </div>
        {(d.fit != null || d.faceless || d.reason) && (
          <div className="space-y-1.5 px-3 pb-2.5">
            <div className="flex flex-wrap gap-1">
              {d.fit != null && (
                <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', d.fit >= 8 ? 'bg-[#199e70]/20 text-good' : 'bg-[#c98500]/15 text-warn')}>Encaje {d.fit}/10</span>
              )}
              {d.faceless && <span className="rounded bg-[#9085e9]/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet">Faceless</span>}
            </div>
            {d.reason && <p className="text-[11px] leading-snug text-muted-foreground">{d.reason}</p>}
          </div>
        )}
        <div className="grid grid-cols-3 gap-px border-y bg-border text-center">
          <Mini label="Subs" value={num(d.subscribers)} />
          <Mini label="Mediana" value={num(d.medianViews)} />
          <Mini label="Outliers" value={String(d.outliers)} />
          <Mini label="Vídeos/sem" value={d.uploadsPerWeek.toFixed(1)} />
          <Mini label="Último" value={d.lastUploadDaysAgo == null ? '—' : ago(d.lastUploadDaysAgo).replace('hace ', '')} />
          <Mini label="Shorts" value={pct(d.shortsShare)} />
        </div>
        {d.topOutliers?.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5 p-2">
            {d.topOutliers.slice(0, 3).map((v) => (
              <button key={v.id} type="button" onClick={() => openVideo(v.id)} title={v.title} className="nodrag relative block overflow-hidden rounded-md">
                <img src={v.thumbnail} alt="" className="aspect-video w-full object-cover" draggable={false} />
                <span className="dark absolute bottom-0.5 left-0.5 rounded bg-black/75 px-1 text-[10px] font-semibold text-hot">{mult(v.score)}</span>
              </button>
            ))}
          </div>
        )}
        <div className="px-3 pb-2 text-[10px] text-muted-foreground">Actualizado {ago(d.updatedAt)}</div>
      </div>
    </>
  );
});

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card px-1 py-1.5">
      <div className="text-sm font-semibold tabular-nums">{value}</div>
      <div className="text-[10px] text-muted-foreground">{label}</div>
    </div>
  );
}

// ---------- Vídeo
export const VideoNode = memo(({ data, selected }: NodeProps) => {
  const d = data as any;
  return (
    <>
      {handles}
      <div className={cn('w-[240px] overflow-hidden rounded-xl border bg-card shadow-lg', selected && 'ring-2 ring-[#3987e5]')}>
        <div className="nodrag relative cursor-pointer" onClick={() => openVideo(d.videoId)} title="Ver estadísticas del vídeo">
          <img src={d.thumbnail} alt="" className="aspect-video w-full object-cover" draggable={false} />
          {d.score != null && <ScoreBadge score={d.score} className="dark absolute left-1.5 top-1.5 bg-black/70" />}
          {d.isShort && <span className="absolute bottom-1.5 right-1.5 rounded bg-[#d55181] px-1 text-[10px] font-semibold text-white">SHORT</span>}
        </div>
        <div className="space-y-1 p-2.5">
          <div className="line-clamp-2 text-xs font-medium leading-snug">{d.title}</div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="truncate">{d.channelTitle}</span>
            <a href={ytVideo(d.videoId)} target="_blank" rel="noreferrer" className="nodrag flex shrink-0 items-center gap-1 tabular-nums hover:text-foreground">
              {num(d.views)} <ExternalLink className="size-3" />
            </a>
          </div>
        </div>
      </div>
    </>
  );
});

// ---------- Nota adhesiva
export const NOTE_COLORS: Record<string, { bg: string; fg: string }> = {
  yellow: { bg: '#fde68a', fg: '#3b2f05' },
  orange: { bg: '#fdba74', fg: '#3d1d04' },
  pink: { bg: '#f9a8d4', fg: '#3f0a26' },
  blue: { bg: '#93c5fd', fg: '#0b2545' },
  green: { bg: '#86efac', fg: '#06301a' },
  violet: { bg: '#c4b5fd', fg: '#22104f' },
  gray: { bg: '#e5e5e5', fg: '#1a1a1a' },
};

function useEditableText(id: string, initial: string) {
  const { updateNodeData } = useReactFlow();
  const [editing, setEditing] = useState(!initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing) {
      ref.current?.focus();
      ref.current?.select();
    }
  }, [editing]);
  return { editing, setEditing, ref, set: (text: string) => updateNodeData(id, { text }) };
}

export const NoteNode = memo(({ id, data, selected }: NodeProps) => {
  const d = data as { text: string; color?: string };
  const c = NOTE_COLORS[d.color ?? 'yellow'] ?? NOTE_COLORS.yellow;
  const { updateNodeData } = useReactFlow();
  const t = useEditableText(id, d.text);
  return (
    <>
      <NodeResizer isVisible={selected} minWidth={140} minHeight={100} color="#3987e5" />
      <NodeToolbar isVisible={selected && !t.editing} position={Position.Top} className="flex gap-1 rounded-lg border bg-popover p-1.5 shadow-xl">
        {Object.entries(NOTE_COLORS).map(([k, v]) => (
          <button key={k} title={k} onClick={() => updateNodeData(id, { color: k })} className={cn('size-5 rounded-full ring-offset-2 ring-offset-popover', d.color === k && 'ring-2 ring-white')} style={{ background: v.bg }} />
        ))}
      </NodeToolbar>
      {handles}
      <div className="size-full rounded-md p-3 shadow-[0_6px_16px_rgba(0,0,0,.35)]" style={{ background: c.bg, color: c.fg, minWidth: 140, minHeight: 100 }} onDoubleClick={() => t.setEditing(true)}>
        {t.editing ? (
          <textarea
            ref={t.ref}
            defaultValue={d.text}
            onBlur={(e) => {
              t.set(e.target.value);
              t.setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
            }}
            className="nodrag nowheel size-full resize-none bg-transparent text-sm leading-snug outline-none placeholder:text-current/50"
            placeholder="Escribe una idea…"
          />
        ) : (
          <div className="size-full overflow-hidden whitespace-pre-wrap text-sm leading-snug">{d.text || <span className="opacity-50">Doble clic para editar</span>}</div>
        )}
      </div>
    </>
  );
});

// ---------- Texto libre
export const TextNode = memo(({ id, data, selected }: NodeProps) => {
  const d = data as { text: string; size?: number };
  const { updateNodeData } = useReactFlow();
  const t = useEditableText(id, d.text);
  const size = d.size ?? 24;
  return (
    <>
      <NodeToolbar isVisible={selected && !t.editing} position={Position.Top} className="flex gap-0.5 rounded-lg border bg-popover p-1 shadow-xl">
        {[16, 24, 36, 56].map((s) => (
          <ToolbarBtn key={s} title={`${s}px`} onClick={() => updateNodeData(id, { size: s })}>
            <span className={cn(size === s && 'font-bold')}>{s === 16 ? 'S' : s === 24 ? 'M' : s === 36 ? 'L' : 'XL'}</span>
          </ToolbarBtn>
        ))}
      </NodeToolbar>
      <div className={cn('min-w-[60px] rounded px-1', selected && 'outline outline-1 outline-[#3987e5]')} style={{ fontSize: size }} onDoubleClick={() => t.setEditing(true)}>
        {t.editing ? (
          <textarea
            ref={t.ref}
            defaultValue={d.text}
            rows={Math.max(1, (d.text || '').split('\n').length)}
            onBlur={(e) => {
              t.set(e.target.value);
              t.setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
            }}
            className="nodrag nowheel w-[min(600px,60vw)] resize-none bg-transparent font-semibold leading-tight outline-none"
            placeholder="Título"
          />
        ) : (
          <div className="whitespace-pre-wrap font-semibold leading-tight">{d.text || <span className="opacity-40">Texto</span>}</div>
        )}
      </div>
    </>
  );
});

// ---------- Marco / grupo
export const FRAME_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#9085e9', '#8a8a8a'];
export const FrameNode = memo(({ id, data, selected }: NodeProps) => {
  const d = data as { title: string; color?: string };
  const color = d.color ?? FRAME_COLORS[0];
  const { updateNodeData } = useReactFlow();
  const [editing, setEditing] = useState(false);
  return (
    <>
      <NodeResizer isVisible={selected} minWidth={240} minHeight={160} color={color} />
      <NodeToolbar isVisible={selected} position={Position.Top} align="start" className="flex gap-1 rounded-lg border bg-popover p-1.5 shadow-xl">
        {FRAME_COLORS.map((c) => (
          <button key={c} onClick={() => updateNodeData(id, { color: c })} className={cn('size-5 rounded-full ring-offset-2 ring-offset-popover', color === c && 'ring-2 ring-white')} style={{ background: c }} />
        ))}
      </NodeToolbar>
      <div className="size-full rounded-2xl border-2" style={{ borderColor: color + '99', background: color + '0f', minWidth: 240, minHeight: 160 }}>
        <div className="absolute -top-8 left-0" onDoubleClick={() => setEditing(true)}>
          {editing ? (
            <input
              autoFocus
              defaultValue={d.title}
              onBlur={(e) => {
                updateNodeData(id, { title: e.target.value });
                setEditing(false);
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              className="nodrag rounded bg-popover px-2 py-0.5 text-sm font-semibold outline-none ring-1 ring-border"
            />
          ) : (
            <span className="rounded-md px-2 py-0.5 text-sm font-semibold" style={{ background: color + '33', color }}>
              {d.title || 'Marco'}
            </span>
          )}
        </div>
      </div>
    </>
  );
});

// ---------- Idea de vídeo (generada desde una idea; se puede ir marcando su estado)
const IDEA_STATUS: { key: string; label: string; color: string }[] = [
  { key: 'pendiente', label: 'Pendiente', color: '#8a8a8a' },
  { key: 'guion', label: 'En guion', color: '#3987e5' },
  { key: 'grabado', label: 'Grabado', color: '#c98500' },
  { key: 'publicado', label: 'Publicado', color: '#199e70' },
  { key: 'descartada', label: 'Descartada', color: '#d03b3b' },
];

type Thumb = { id: string; thumbnail: string; title: string; views: number };

function ThumbRow({ items, cols = 3 }: { items?: Thumb[]; cols?: number }) {
  if (!items?.length) return null;
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {items.map((t) => (
        <button key={t.id} type="button" onClick={() => openVideo(t.id)} title={`${t.title} · ${num(t.views)} vistas`} className="nodrag block overflow-hidden rounded-md">
          <img src={t.thumbnail} alt="" className="aspect-video w-full object-cover" draggable={false} />
        </button>
      ))}
    </div>
  );
}

export const IdeaNode = memo(({ id, data, selected }: NodeProps) => {
  const d = data as any;
  const { updateNodeData } = useReactFlow();
  const st = IDEA_STATUS.find((x) => x.key === d.status) ?? IDEA_STATUS[0];
  const next = () => updateNodeData(id, { status: IDEA_STATUS[(IDEA_STATUS.indexOf(st) + 1) % IDEA_STATUS.length].key });
  const a = useActions();
  return (
    <>
      <NodeToolbar isVisible={selected} position={Position.Top} className="flex gap-0.5 rounded-lg border bg-popover p-1 shadow-xl">
        <ToolbarBtn title="Enviar esta idea al Kanban del proyecto" onClick={() => a.sendIdeas([id])}>
          <SquareKanban className="size-3.5" /> {d.sentTo ? 'Enviar otra vez' : 'Al Kanban'}
        </ToolbarBtn>
      </NodeToolbar>
      {handles}
      <div className={cn('space-y-3 rounded-xl border bg-card p-4 shadow-lg', selected && 'ring-2 ring-[#3987e5]', st.key === 'descartada' && 'opacity-50')} style={{ width: d.width ?? 360, borderTop: `3px solid ${st.color}`, ...(d.accent ? { borderLeft: `3px solid ${d.accent}` } : {}) }}>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <Lightbulb className="size-3.5 text-warn" /> Idea de vídeo
          </span>
          <button onClick={next} title="Cambiar estado" className="nodrag rounded-full px-2 py-0.5 text-[11px] font-semibold text-white" style={{ background: st.color }}>
            {st.label}
          </button>
        </div>
        <div className="text-[15px] font-semibold leading-snug">{d.titulo}</div>
        {d.sentTo && <div className="text-[11px] font-medium text-good">✓ En el Kanban del proyecto</div>}
        <p className="text-xs leading-relaxed text-muted-foreground">{d.angulo}</p>
        <div className="rounded-lg bg-muted/60 p-2.5">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-foreground/80">
            <Palette className="size-3.5" /> Miniatura{d.formula ? ` · ${d.formula}` : ''}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">{d.miniatura}</p>
        </div>
        {d.inspiration?.length > 0 && (
          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">Inspirada en</div>
            <ThumbRow items={d.inspiration} />
          </div>
        )}
      </div>
    </>
  );
});

// ---------- Fórmula de miniatura (sacada de los outliers por Claude)
export const FormulaNode = memo(({ data, selected }: NodeProps) => {
  const d = data as any;
  return (
    <>
      {handles}
      <div className={cn('w-[440px] space-y-3 rounded-xl border bg-card p-4 shadow-lg', selected && 'ring-2 ring-[#3987e5]')} style={{ borderTop: '3px solid #9085e9' }}>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-violet">
          <Palette className="size-3.5" /> Fórmula de miniatura
        </div>
        <div className="text-base font-semibold leading-snug">{d.nombre}</div>
        <p className="text-xs leading-relaxed text-muted-foreground">{d.descripcion}</p>
        {d.elementos?.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-foreground/85">
            {d.elementos.map((e: string, i: number) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        )}
        {(d.texto || d.colores) && (
          <div className="grid grid-cols-2 gap-2 text-[11px] leading-relaxed">
            {d.texto && (
              <div className="rounded-lg bg-muted/60 p-2">
                <div className="mb-0.5 font-semibold text-foreground/80">Texto</div>
                <div className="text-muted-foreground">{d.texto}</div>
              </div>
            )}
            {d.colores && (
              <div className="rounded-lg bg-muted/60 p-2">
                <div className="mb-0.5 font-semibold text-foreground/80">Colores</div>
                <div className="text-muted-foreground">{d.colores}</div>
              </div>
            )}
          </div>
        )}
        {d.examples?.length > 0 && (
          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">Ejemplos reales</div>
            <ThumbRow items={d.examples} cols={2} />
          </div>
        )}
      </div>
    </>
  );
});

/** Pinta **negritas** dentro de un texto corto. */
function Inline({ text }: { text: string }) {
  const parts = String(text).split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((p, i) => (i % 2 ? <b key={i} className="text-foreground">{p}</b> : p))}</>;
}

// ---------- Tarjeta de resumen (tu idea, ficha del nicho, plan para empezar)
export const InsightNode = memo(({ data, selected }: NodeProps) => {
  const d = data as any;
  const ICONS: Record<string, React.ReactNode> = {
    niche: <Gauge className="size-4 text-info" />,
    plan: <Rocket className="size-4 text-good" />,
    diagnosis: <Stethoscope className="size-4 text-info" />,
    angle: <Target className="size-4" style={{ color: d.accent }} />,
    format: <Clapperboard className="size-4 text-warn" />,
    avoid: <Ban className="size-4 text-bad" />,
    strategy: <Sparkles className="size-4 text-violet" />,
  };
  const icon = ICONS[d.icon] ?? <Lightbulb className="size-4 text-warn" />;
  const tone = d.score >= 70 ? '#0ca30c' : d.score >= 55 ? 'var(--good)' : d.score >= 40 ? '#c98500' : '#d03b3b';
  return (
    <>
      {handles}
      <div className={cn('space-y-3 rounded-xl border bg-card p-5 shadow-lg', selected && 'ring-2 ring-[#3987e5]')} style={{ width: d.width ?? 840, ...(d.accent ? { borderTop: `3px solid ${d.accent}` } : {}) }}>
        {d.kicker && <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: d.accent ?? 'var(--muted-foreground)' }}>{d.kicker}</div>}
        <div className="flex items-center gap-2 text-base font-semibold leading-snug">
          {icon} {d.title}
        </div>
        {d.score != null && (
          <div className="flex items-end gap-3">
            <span className="text-5xl font-semibold tabular-nums" style={{ color: tone }}>
              {d.score}
            </span>
            <span className="pb-1.5 text-sm font-medium">{d.verdict}</span>
          </div>
        )}
        {d.meters?.length > 0 && (
          <div className="grid grid-cols-2 gap-x-6 gap-y-2">
            {d.meters.map(([label, value]: [string, number]) => {
              const good = label === 'Competencia' ? 100 - value : value;
              const c = good >= 65 ? '#0ca30c' : good >= 40 ? '#c98500' : '#d03b3b';
              return (
                <div key={label}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="tabular-nums">{value}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted">
                    <div className="h-full rounded-full" style={{ width: `${value}%`, background: c }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {d.body && (d.markdown ? <div className="nowheel max-h-[900px] overflow-y-auto"><Markdown>{d.body}</Markdown></div> : <div className="text-sm leading-relaxed text-foreground/85 [&_p]:my-0"><Markdown>{d.body}</Markdown></div>)}
        {d.warnings?.length > 0 && (
          <div className="space-y-1 rounded-lg border border-[#c98500]/40 bg-[#c98500]/10 p-2.5 text-xs text-warn">
            {d.warnings.map((w: string, i: number) => (
              <div key={i}>⚠️ {w}</div>
            ))}
          </div>
        )}
        {d.bullets?.length > 0 && (
          <ul className="list-disc space-y-1 pl-4 text-sm text-foreground/85">
            {d.bullets.map((b: string, i: number) => (
              <li key={i}>
                <Inline text={b} />
              </li>
            ))}
          </ul>
        )}
        {d.sections?.map(([title, items]: [string, string[]]) =>
          items.length ? (
            <div key={title}>
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</div>
              <ul className="list-disc space-y-1 pl-4 text-sm text-foreground/85">
                {items.map((b, i) => (
                  <li key={i}>
                    <Inline text={b} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null,
        )}
      </div>
    </>
  );
});

export const nodeTypes = { channel: ChannelNode, video: VideoNode, note: NoteNode, text: TextNode, frame: FrameNode, idea: IdeaNode, formula: FormulaNode, insight: InsightNode };
