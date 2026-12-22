import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChannelAvatar } from '@/components/app/shared';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { toast } from 'sonner';
import {
  ArrowLeft,
  BarChart3,
  FolderKanban,
  Check,
  Frame,
  Hand,
  LayoutGrid,
  Loader2,
  MousePointer2,
  RefreshCw,
  StickyNote,
  Type,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Board, ChannelCardData, CompetitionAnalysis, NicheChannel, ScoredVideo } from '@/lib/types';
import { num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { BoardCtx, nodeTypes, type BoardActions } from './nodes';
import { layoutBoard } from '@/lib/boardLayout';
import CompetitionPanel from './CompetitionPanel';

export default function BoardCanvas({ boardId }: { boardId: string }) {
  return (
    <ReactFlowProvider>
      <TooltipProvider delayDuration={200}>
        <Canvas boardId={boardId} />
      </TooltipProvider>
    </ReactFlowProvider>
  );
}

const rid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;

function serialize(nodes: Node[]) {
  return nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: n.position,
    data: n.data,
    width: n.width ?? undefined,
    height: n.height ?? undefined,
    style: n.style,
    zIndex: n.zIndex,
  }));
}

function Canvas({ boardId }: { boardId: string }) {
  const rf = useReactFlow();
  const [board, setBoard] = useState<Board | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [tool, setTool] = useState<'select' | 'hand'>('select');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [panel, setPanel] = useState(false);
  const [analysis, setAnalysis] = useState<CompetitionAnalysis | undefined>();
  const [addOpen, setAddOpen] = useState(false);
  const [discover, setDiscover] = useState<{ from: string; list: NicheChannel[] | null } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState<string[] | null>(null);
  const loaded = useRef(false);
  const wrapper = useRef<HTMLDivElement>(null);

  // ---------- carga
  useEffect(() => {
    api<Board>(`/api/boards/${boardId}`).then((b) => {
      setBoard(b);
      setAnalysis(b.analysis);
      setNodes(b.nodes.map((n) => ({ ...n, zIndex: n.type === 'frame' ? -1 : n.zIndex })) as Node[]);
      setEdges(b.edges as Edge[]);
      // El lienzo se monta después de cargar el panel: antes de eso, React Flow ignora la vista
      setTimeout(() => (b.viewport ? rf.setViewport(b.viewport) : rf.fitView({ padding: 0.2, maxZoom: 1 })), 50);
      setTimeout(() => (loaded.current = true), 100);
    });
  }, [boardId]);

  // ---------- autoguardado
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useCallback(
    (patch: Partial<Board> = {}) => {
      setSaveState('saving');
      return api<Board>(`/api/boards/${boardId}`, {
        method: 'PUT',
        body: { nodes: serialize(rf.getNodes()), edges: rf.getEdges(), viewport: rf.getViewport(), ...patch },
        silent: true,
      })
        .then((b) => {
          setSaveState('saved');
          return b;
        })
        .catch((e) => {
          setSaveState('dirty');
          toast.error('No se pudo guardar el panel');
          throw e;
        });
    },
    [boardId, rf],
  );
  useEffect(() => {
    if (!loaded.current) return;
    setSaveState('dirty');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => save(), 700);
  }, [nodes, edges]);

  const target = board?.targetChannelId ?? (nodes.find((n) => n.type === 'channel' && n.data.role === 'target')?.data.channelId as string | undefined);

  // ---------- helpers
  const centerPos = (dx = 0, dy = 0) => {
    const r = wrapper.current?.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: (r?.left ?? 0) + (r?.width ?? 800) / 2, y: (r?.top ?? 0) + (r?.height ?? 600) / 2 });
    return { x: p.x + dx, y: p.y + dy };
  };

  const addNote = useCallback((text = '', color = 'yellow', pos?: { x: number; y: number }) => {
    const id = rid('note');
    rf.addNodes({ id, type: 'note', position: pos ?? centerPos(-100 + Math.random() * 40, -80 + Math.random() * 40), data: { text, color }, width: 220, height: 180 });
  }, [rf]);
  const addText = () => rf.addNodes({ id: rid('text'), type: 'text', position: centerPos(-100, -20), data: { text: '', size: 36 } });
  const addFrame = () => rf.addNodes({ id: rid('frame'), type: 'frame', position: centerPos(-300, -200), data: { title: 'Marco' }, width: 600, height: 400, zIndex: -1 });

  const addVideo = useCallback((v: Pick<ScoredVideo, 'id' | 'title' | 'thumbnail' | 'views' | 'score' | 'channelTitle' | 'isShort' | 'channelId'>, pos?: { x: number; y: number }, from?: string) => {
    const id = `vid-${v.id}`;
    if (rf.getNode(id)) {
      toast.info('Ese vídeo ya está en el panel');
      return;
    }
    rf.addNodes({ id, type: 'video', position: pos ?? centerPos(-120, -90), data: { videoId: v.id, title: v.title, thumbnail: v.thumbnail, views: v.views, score: v.score, channelTitle: v.channelTitle, isShort: v.isShort, channelId: v.channelId } });
    const src = from ?? (rf.getNode(`ch-${v.channelId}`) ? `ch-${v.channelId}` : undefined);
    if (src) rf.addEdges({ id: rid('e'), source: src, target: id, sourceHandle: 'b', targetHandle: 't' });
  }, [rf]);

  async function addChannel(input: string, role: 'target' | 'competitor', pos?: { x: number; y: number }, linkFrom?: string) {
    const card = await api<ChannelCardData>(`/api/boards/${boardId}/card`, { body: { input, role } });
    const id = `ch-${card.channelId}`;
    if (rf.getNode(id)) {
      toast.info(`${card.title} ya está en el panel`);
      return;
    }
    if (role === 'target') await setTargetChannel(card.channelId);
    rf.addNodes({ id, type: 'channel', position: pos ?? centerPos(-150, -120), data: card as any });
    if (linkFrom) rf.addEdges({ id: rid('e'), source: linkFrom, target: id, sourceHandle: 'r', targetHandle: 'l' });
    toast.success(`${card.title} añadido`);
  }

  async function setTargetChannel(channelId: string) {
    setNodes((ns) => ns.map((n) => (n.type === 'channel' ? { ...n, data: { ...n.data, role: n.data.channelId === channelId ? 'target' : 'competitor' } } : n)));
    const b = await save({ targetChannelId: channelId });
    setBoard(b);
  }

  const actions: BoardActions = useMemo(
    () => ({
      spawnOutliers: (nodeId) => {
        const n = rf.getNode(nodeId);
        const d = n?.data as unknown as ChannelCardData;
        if (!n || !d?.topOutliers?.length) return toast.info('Este canal no tiene outliers en la muestra');
        const w = n.measured?.width ?? 300;
        const h = n.measured?.height ?? 320;
        d.topOutliers.forEach((v, i) => {
          addVideo({ ...v, channelTitle: d.title, isShort: false, channelId: d.channelId }, { x: n.position.x + (i % 3) * 260 - 260 + w / 2 - 120, y: n.position.y + h + 60 + Math.floor(i / 3) * 230 }, nodeId);
        });
      },
      setTarget: (cid) => setTargetChannel(cid),
      refreshNode: async (nodeId) => {
        const n = rf.getNode(nodeId);
        if (!n) return;
        const card = await api<ChannelCardData>(`/api/boards/${boardId}/card`, { body: { input: n.data.channelId, role: n.data.role } });
        rf.updateNodeData(nodeId, card as any);
      },
      sendIdeas: (nodeIds) => setSending(nodeIds),
      discoverFrom: async (nodeId) => {
        const n = rf.getNode(nodeId);
        if (!n) return;
        setDiscover({ from: nodeId, list: null });
        try {
          const existing = rf.getNodes().filter((x) => x.type === 'channel').map((x) => x.data.channelId as string);
          const list = await api<NicheChannel[]>('/api/channel/discover', { body: { channelId: n.data.channelId, exclude: existing } });
          setDiscover({ from: nodeId, list });
        } catch {
          setDiscover(null);
        }
      },
    }),
    [rf, boardId, addVideo],
  );

  async function refreshAll() {
    setRefreshing(true);
    try {
      const b = await api<Board>(`/api/boards/${boardId}/refresh`, { body: {} });
      setNodes((ns) => ns.map((n) => (n.type === 'channel' ? { ...n, data: b.nodes.find((x) => x.id === n.id)?.data ?? n.data } : n)));
      toast.success('Estadísticas actualizadas');
    } finally {
      setRefreshing(false);
    }
  }

  /** Añade la estrategia de la IA como un bloque de tarjetas (diagnóstico, formato, evitar y un ángulo por columna con sus ideas). */
  function addStrategy(a: CompetitionAnalysis) {
    const ai = a.ai;
    if (!ai) return;
    const g = `strategy-${Date.now().toString(36)}`;
    const all = rf.getNodes().filter((n) => n.type !== 'frame' || !n.data?.group);
    const maxX = all.length ? Math.max(...all.map((n) => n.position.x + (n.measured?.width ?? n.width ?? 300))) : 0;
    const minY = all.length ? Math.min(...all.map((n) => n.position.y)) : 0;
    const x0 = maxX + 320;
    const y0 = minY;
    const when = new Date(ai.generatedAt).toLocaleDateString('es', { day: 'numeric', month: 'short' });
    const COLORS = ['#3987e5', '#d95926', '#199e70', '#d55181', '#c98500'];
    const thumbs = new Map(a.topOutliers.map((v) => [v.id, { id: v.id, thumbnail: v.thumbnail, title: v.title, views: v.views }]));
    const added: Node[] = [];
    const newEdges: Edge[] = [];
    const node = (id: string, type: string, data: Record<string, any>, x = x0, y = y0) => {
      const n = { id: `${g}-${id}`, type, position: { x, y }, data: { ...data, group: g } } as Node;
      added.push(n);
      return n.id;
    };
    const COL = 440;
    const GAP = 60;
    const st = ai.strategy;
    if (!st) {
      // Análisis antiguo (solo texto): una tarjeta con el Markdown bien formateado
      node('md', 'insight', { icon: 'strategy', title: 'Estrategia IA', kicker: `${ai.model} · ${when}`, body: ai.text, markdown: true, width: 900, accent: '#9085e9' });
    } else {
      const f = st.formato ?? {};
      node('diag', 'insight', { icon: 'diagnosis', kicker: `Estrategia IA · ${when}`, title: st.titulo || 'Diagnóstico', body: st.diagnostico, warnings: st.avisos ?? [], width: COL * 2 + GAP, accent: '#8fbcf3' });
      node('format', 'insight', { icon: 'format', title: 'Formato y cadencia', width: COL, accent: '#c98500', bullets: [f.duracion && `**Duración:** ${f.duracion}`, f.shorts && `**Shorts:** ${f.shorts}`, f.frecuencia && `**Frecuencia:** ${f.frecuencia}`, f.dia && `**Día:** ${f.dia}`, f.notas].filter(Boolean) });
      if (st.evitar?.length) node('avoid', 'insight', { icon: 'avoid', title: 'Qué evitar', width: COL, accent: '#d03b3b', bullets: st.evitar });
      st.angulos.forEach((ang, i) => {
        const color = COLORS[i % COLORS.length];
        const aid = node(`ang-${i}`, 'insight', { icon: 'angle', kicker: `Ángulo ${i + 1}`, title: ang.nombre, width: COL, accent: color, bullets: ang.evidencia, sections: [['Por qué', [ang.porque]], ['Qué hacer', [ang.recomendacion]]] });
        st.ideas
          .filter((x) => x.grupo === i + 1)
          .forEach((idea, j) => {
            const iid = node(`idea-${i}-${j}`, 'idea', { titulo: idea.titulo, angulo: idea.angulo, miniatura: idea.miniatura, inspiration: (idea.basadoEn ?? []).map((id) => thumbs.get(id)).filter(Boolean), status: 'pendiente', width: COL, accent: color });
            if (j === 0) newEdges.push({ id: `${g}-e-${i}`, source: aid, target: iid, sourceHandle: 'b', targetHandle: 't', style: { stroke: color, strokeWidth: 2 } } as Edge);
          });
      });
    }
    rf.addNodes(added);
    rf.addEdges(newEdges);

    // Cuando React Flow ya ha medido las tarjetas: colocarlas sin solapes y enmarcar el bloque
    setTimeout(() => {
      const H = (id: string) => rf.getNode(id)?.measured?.height ?? 300;
      const pos = new Map<string, { x: number; y: number }>();
      let bottom = y0 + 50;
      const id = (k: string) => `${g}-${k}`;
      if (!st) {
        pos.set(id('md'), { x: x0, y: y0 + 50 });
        bottom = y0 + 50 + H(id('md'));
      } else {
        const top = y0 + 50;
        pos.set(id('diag'), { x: x0, y: top });
        pos.set(id('format'), { x: x0 + 2 * (COL + GAP), y: top });
        let right = top + H(id('format'));
        if (rf.getNode(id('avoid'))) {
          pos.set(id('avoid'), { x: x0 + 2 * (COL + GAP), y: right + 30 });
          right += 30 + H(id('avoid'));
        }
        const y2 = Math.max(top + H(id('diag')), right) + 90;
        bottom = y2;
        st.angulos.forEach((_, i) => {
          const x = x0 + i * (COL + GAP);
          let y = y2;
          pos.set(id(`ang-${i}`), { x, y });
          y += H(id(`ang-${i}`)) + 50;
          st.ideas.filter((x) => x.grupo === i + 1).forEach((_, j) => {
            pos.set(id(`idea-${i}-${j}`), { x, y });
            y += H(id(`idea-${i}-${j}`)) + 30;
          });
          bottom = Math.max(bottom, y);
        });
      }
      const cols = st ? Math.max(3, st.angulos.length) : 0;
      const width = st ? cols * COL + (cols - 1) * GAP : 900;
      const frame = { id: `${g}-frame`, type: 'frame', position: { x: x0 - 40, y: y0 }, data: { title: `Estrategia IA · ${when}`, color: '#9085e9', group: g }, width: width + 80, height: bottom - y0 + 40, zIndex: -1 } as Node;
      setNodes((ns) => [...ns.map((n) => (pos.has(n.id) ? { ...n, position: pos.get(n.id)! } : n)), frame]);
      setTimeout(() => rf.fitView({ nodes: [...added.map((n) => ({ id: n.id })), { id: frame.id }], padding: 0.08, duration: 500 }), 80);
      toast.success('Estrategia añadida al panel');
    }, 180);
  }

  /** Organiza todo el panel en formato mapa (con Deshacer). */
  function autoLayout() {
    const ns = rf.getNodes();
    if (!ns.length) return;
    const before = { nodes: ns, edges: rf.getEdges() };
    const DEF: Record<string, [number, number]> = { channel: [300, 380], video: [240, 230], note: [220, 180], text: [300, 60], idea: [360, 420], formula: [440, 600], insight: [840, 500], frame: [600, 400] };
    const res = layoutBoard(
      ns.map((n) => ({
        id: n.id,
        type: n.type,
        data: n.data as Record<string, any>,
        position: n.position,
        w: n.measured?.width ?? n.width ?? DEF[n.type ?? '']?.[0] ?? 240,
        h: n.measured?.height ?? n.height ?? DEF[n.type ?? '']?.[1] ?? 200,
      })),
      before.edges as any,
    );
    const remove = new Set(res.removeIds);
    setNodes((cur) => [...cur.filter((n) => !remove.has(n.id)).map((n) => (res.positions.has(n.id) ? { ...n, position: res.positions.get(n.id)! } : n)), ...(res.frames as Node[])]);
    setEdges((cur) => [...cur.map((e) => (res.handles.has(e.id) ? { ...e, ...res.handles.get(e.id) } : e)), ...(res.newEdges as Edge[])]);
    setTimeout(() => rf.fitView({ padding: 0.1, duration: 500 }), 120);
    toast.success('Panel organizado', {
      action: {
        label: 'Deshacer',
        onClick: () => {
          setNodes(before.nodes);
          setEdges(before.edges);
        },
      },
      duration: 8000,
    });
  }

  const onConnect = useCallback((c: Connection) => setEdges((es) => addEdge({ ...c, id: rid('e') }, es)), [setEdges]);

  // Doble clic en el lienzo vacío = nueva nota (como en Miro)
  const onDoubleClick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement;
    if (!el.classList.contains('react-flow__pane')) return;
    addNote('', 'yellow', rf.screenToFlowPosition({ x: e.clientX - 110, y: e.clientY - 90 }));
  };

  // Atajos de teclado
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable]') || e.metaKey || e.ctrlKey) return;
      if (e.key === 'n') addNote();
      if (e.key === 't') addText();
      if (e.key === 'f') addFrame();
      if (e.key === 'v') setTool('select');
      if (e.key === 'h') setTool('hand');
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [addNote]);

  async function rename(name: string) {
    if (!board || !name.trim() || name === board.name) return;
    const b = await save({ name: name.trim() });
    setBoard(b);
  }

  if (!board) return <div className="flex h-full items-center justify-center text-sm text-muted-foreground"><Loader2 className="mr-2 size-4 animate-spin" />Cargando panel…</div>;

  const channelCount = nodes.filter((n) => n.type === 'channel').length;

  return (
    <BoardCtx.Provider value={actions}>
      <div ref={wrapper} className="relative h-full w-full" onDoubleClick={onDoubleClick}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          connectionMode={ConnectionMode.Loose}
          minZoom={0.1}
          maxZoom={2.5}
          zoomOnDoubleClick={false}
          panOnScroll
          selectionOnDrag={tool === 'select'}
          panOnDrag={tool === 'hand' ? true : [1, 2]}
          onMoveEnd={() => loaded.current && (clearTimeout(saveTimer.current), (saveTimer.current = setTimeout(() => save(), 700)))}
          defaultEdgeOptions={{ style: { strokeWidth: 2 } }}
          className={cn(tool === 'hand' && 'cursor-grab')}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="oklch(0.4 0 0)" />
          <Controls position="bottom-left" showInteractive={false} />
          {!panel && <MiniMap position="bottom-right" pannable zoomable nodeColor={(n) => (n.type === 'channel' ? (n.data.role === 'target' || n.data.role === 'reference' ? '#c98500' : '#3987e5') : n.type === 'note' ? '#fde68a' : n.type === 'video' ? '#d95926' : n.type === 'idea' ? '#199e70' : n.type === 'formula' ? '#9085e9' : n.type === 'insight' ? '#8fbcf3' : '#555')} />}

          <Panel position="top-left" className="!m-3 flex max-w-[calc(100%-1.5rem)] flex-wrap items-start gap-2">
            <div className="flex items-center gap-2 rounded-xl border bg-card/95 px-2 py-1.5 shadow-lg backdrop-blur">
            <Button size="icon-sm" variant="ghost" asChild>
              <a href="/boards" title="Volver a paneles">
                <ArrowLeft className="size-4" />
              </a>
            </Button>
            <input defaultValue={board.name} size={1} onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} className="w-44 rounded bg-transparent px-1 text-sm font-semibold outline-none focus:ring-1 focus:ring-border" />
            {board.projectId && (
              <a href={`/projects/${board.projectId}`} className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium hover:bg-accent/70" title="Abrir el proyecto">
                Proyecto ↗
              </a>
            )}
            <span className="flex items-center gap-1 pr-1 text-[11px] text-muted-foreground">
              {saveState === 'saved' ? <Check className="size-3" /> : <Loader2 className="size-3 animate-spin" />}
              {saveState === 'saved' ? 'Guardado' : 'Guardando'}
            </span>
            </div>

            <div className="flex items-center gap-0.5 rounded-xl border bg-card/95 p-1 shadow-lg backdrop-blur">
            <Tool active={tool === 'select'} onClick={() => setTool('select')} tip="Seleccionar (V)">
              <MousePointer2 className="size-4" />
            </Tool>
            <Tool active={tool === 'hand'} onClick={() => setTool('hand')} tip="Mover lienzo (H) · también Espacio + arrastrar">
              <Hand className="size-4" />
            </Tool>
            <Sep />
            <Tool onClick={() => addNote()} tip="Nota adhesiva (N) · o doble clic en el lienzo">
              <StickyNote className="size-4" />
            </Tool>
            <Tool onClick={addText} tip="Texto (T)">
              <Type className="size-4" />
            </Tool>
            <Tool onClick={addFrame} tip="Marco / grupo (F)">
              <Frame className="size-4" />
            </Tool>
            <Sep />
            <Tool onClick={() => setAddOpen(true)} tip="Añadir canal">
              <UserPlus className="size-4" /> <span className="text-xs">Canal</span>
            </Tool>
            <Tool
              onClick={() => {
                const t = nodes.find((n) => n.type === 'channel' && n.data.role === 'target');
                if (!t) return toast.info('Primero añade o marca un canal objetivo');
                actions.discoverFrom(t.id);
              }}
              tip="Descubrir competidores del canal objetivo (≈100 unidades)"
            >
              <Users className="size-4" />
            </Tool>
            <Tool onClick={autoLayout} tip="Organizar todo el panel (se puede deshacer)">
              <LayoutGrid className="size-4" />
            </Tool>
            <Tool onClick={refreshAll} tip="Actualizar estadísticas de todos los canales">
              {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            </Tool>
            <Sep />
            {nodes.some((n) => n.type === 'idea') && (
              <Tool onClick={() => setSending(nodes.filter((n) => n.type === 'idea' && !n.data.sentTo).map((n) => n.id))} tip="Enviar las ideas del panel al Kanban de un proyecto">
                <FolderKanban className="size-4" /> <span className="text-xs">Al Kanban</span>
              </Tool>
            )}
            <Tool active={panel} onClick={() => setPanel(!panel)} tip="Análisis de competencia y dónde tirar">
              <BarChart3 className="size-4" /> <span className="text-xs">Análisis</span>
            </Tool>
          </div>
          </Panel>

        </ReactFlow>

          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <div className="pointer-events-auto max-w-md rounded-2xl border bg-card/90 p-6 text-center shadow-xl backdrop-blur">
                <div className="mb-1 text-lg font-semibold">Panel vacío</div>
                <p className="mb-4 text-sm text-muted-foreground">Empieza añadiendo tu canal (o el que quieres analizar) como objetivo. Después añade competidores o deja que los busquemos.</p>
                <Button onClick={() => setAddOpen(true)}>
                  <UserPlus className="size-4" /> Añadir canal objetivo
                </Button>
                <p className="mt-3 text-xs text-muted-foreground">Doble clic en el lienzo para crear una nota · N, T, F para nota, texto y marco</p>
              </div>
            </div>
          )}

        {panel && (
          <CompetitionPanel
            boardId={boardId}
            analysis={analysis}
            setAnalysis={setAnalysis}
            onClose={() => setPanel(false)}
            hasTarget={!!target}
            addNote={(text, color) => addNote(text, color)}
            addVideo={(v) => addVideo(v)}
            addStrategy={(a) => addStrategy(a)}
          />
        )}

        <AddChannelDialog open={addOpen} onOpenChange={setAddOpen} hasChannels={channelCount > 0} hasTarget={!!target} onAdd={(input, role, i) => addChannel(input, role, centerPos(-150 + (i % 3) * 340, -120 + Math.floor(i / 3) * 360))} />
        <SendToProjectDialog
          nodeIds={sending}
          board={board}
          onClose={() => setSending(null)}
          onSent={(projectId, ids) => {
            ids.forEach((id) => rf.updateNodeData(id, { sentTo: projectId }));
            if (!board.projectId) setBoard({ ...board, projectId });
          }}
        />
        <DiscoverDialog
          state={discover}
          onClose={() => setDiscover(null)}
          existing={new Set(nodes.filter((n) => n.type === 'channel').map((n) => n.data.channelId as string))}
          onAdd={async (c, i) => {
            const from = discover && rf.getNode(discover.from);
            const pos = from ? { x: from.position.x + 420 + (i % 3) * 340, y: from.position.y - 200 + Math.floor(i / 3) * 360 } : undefined;
            await addChannel(c.id, 'competitor', pos, discover?.from);
          }}
        />
      </div>
    </BoardCtx.Provider>
  );
}

function Tool({ children, onClick, tip, active }: { children: React.ReactNode; onClick: () => void; tip: string; active?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button onClick={onClick} className={cn('flex h-8 items-center gap-1.5 rounded-lg px-2 text-foreground/85 hover:bg-accent hover:text-foreground', active && 'bg-accent text-foreground')}>
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{tip}</TooltipContent>
    </Tooltip>
  );
}
const Sep = () => <div className="mx-1 h-5 w-px bg-border" />;

function AddChannelDialog({ open, onOpenChange, onAdd, hasChannels, hasTarget }: { open: boolean; onOpenChange: (o: boolean) => void; onAdd: (input: string, role: 'target' | 'competitor', index: number) => Promise<void>; hasChannels: boolean; hasTarget: boolean }) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  async function go(role: 'target' | 'competitor') {
    if (!input.trim()) return;
    setBusy(role);
    try {
      const lines = input.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      await Promise.all(lines.map((l, i) => onAdd(l, lines.length > 1 ? 'competitor' : role, i).catch(() => {})));
      setInput('');
      onOpenChange(false);
    } finally {
      setBusy(null);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Añadir canal al panel</DialogTitle>
          <DialogDescription>URL, @handle o ID. Puedes pegar varios separados por comas o saltos de línea (se añadirán como competidores).</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          placeholder="@canal o https://youtube.com/@canal"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && go(hasTarget || hasChannels ? 'competitor' : 'target')}
        />
        <div className="flex justify-end gap-2">
          <Button variant={hasTarget ? 'secondary' : 'default'} disabled={!!busy || !input.trim()} onClick={() => go('target')}>
            {busy === 'target' && <Loader2 className="size-4 animate-spin" />} Como objetivo
          </Button>
          <Button variant={hasTarget ? 'default' : 'secondary'} disabled={!!busy || !input.trim()} onClick={() => go('competitor')}>
            {busy === 'competitor' && <Loader2 className="size-4 animate-spin" />} Como competidor
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DiscoverDialog({ state, onClose, onAdd, existing }: { state: { from: string; list: NicheChannel[] | null } | null; onClose: () => void; onAdd: (c: NicheChannel, i: number) => Promise<void>; existing: Set<string> }) {
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const count = useRef(0);
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Competidores sugeridos</DialogTitle>
          <DialogDescription>Canales que aparecen al buscar los temas que mejor le funcionan al canal.</DialogDescription>
        </DialogHeader>
        {!state?.list ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Buscando competidores…
          </div>
        ) : (
          <div className="max-h-[60vh] space-y-1.5 overflow-auto">
            {state.list.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No se han encontrado competidores nuevos.</p>}
            {state.list.map((c) => {
              const added = existing.has(c.id);
              return (
                <div key={c.id} className="flex items-center gap-3 rounded-lg border p-2">
                  <ChannelAvatar src={c.thumbnail} name={c.title} px={36} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{c.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {num(c.subscribers)} subs · {num(c.videoCount)} vídeos · {c.appearances} apariciones
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={added ? 'ghost' : 'secondary'}
                    disabled={added || busy.has(c.id)}
                    onClick={async () => {
                      setBusy((b) => new Set(b).add(c.id));
                      const i = count.current++;
                      await onAdd(c, i).finally(() =>
                        setBusy((b) => {
                          const n = new Set(b);
                          n.delete(c.id);
                          return n;
                        }),
                      );
                    }}
                  >
                    {busy.has(c.id) ? <Loader2 className="size-3.5 animate-spin" /> : added ? <Check className="size-3.5" /> : null}
                    {added ? 'En el panel' : 'Añadir'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SendToProjectDialog({ nodeIds, board, onClose, onSent }: { nodeIds: string[] | null; board: Board; onClose: () => void; onSent: (projectId: string, ids: string[]) => void }) {
  const rf = useReactFlow();
  const [projects, setProjects] = useState<{ id: string; name: string; color: string }[] | null>(null);
  const [projectId, setProjectId] = useState<string>('');
  const [link, setLink] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!nodeIds) return;
    setProjectId(board.projectId ?? '');
    api<{ id: string; name: string; color: string }[]>('/api/projects', { silent: true }).then(setProjects).catch(() => setProjects([]));
  }, [nodeIds]);

  async function send() {
    if (!nodeIds?.length || !projectId) return;
    setBusy(true);
    try {
      const items = nodeIds
        .map((id) => rf.getNode(id)?.data as any)
        .filter(Boolean)
        .map((d) => ({ title: d.titulo, angle: d.angulo, thumbnail: d.miniatura, formula: d.formula, inspiration: d.inspiration ?? [], source: 'board', boardId: board.id }));
      await api(`/api/projects/${projectId}/items`, { body: { items } });
      if (link && !board.projectId) await api(`/api/boards/${board.id}`, { method: 'PUT', body: { projectId } });
      onSent(projectId, nodeIds);
      toast.success(`${items.length} idea(s) en el Kanban`, { action: { label: 'Abrir', onClick: () => (location.href = `/projects/${projectId}`) } });
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!nodeIds} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar {nodeIds?.length ?? 0} idea(s) al Kanban</DialogTitle>
          <DialogDescription>Entran en la columna «Ideas» del proyecto, con su concepto de miniatura y los outliers que las inspiran.</DialogDescription>
        </DialogHeader>
        {nodeIds?.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todas las ideas de este panel ya están en el Kanban.</p>
        ) : projects === null ? (
          <div className="py-6 text-center text-sm text-muted-foreground">Cargando proyectos…</div>
        ) : projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aún no tienes proyectos. <a href="/projects" className="underline">Crea uno</a> y vuelve.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="max-h-64 space-y-1 overflow-auto">
              {projects.map((p) => (
                <button key={p.id} onClick={() => setProjectId(p.id)} className={cn('flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm', projectId === p.id ? 'border-foreground/50 bg-accent' : 'hover:bg-accent/60')}>
                  <span className="size-2.5 rounded-full" style={{ background: p.color }} /> {p.name}
                </button>
              ))}
            </div>
            {!board.projectId && (
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" checked={link} onChange={(e) => setLink(e.target.checked)} /> Vincular también este panel al proyecto
              </label>
            )}
            <div className="flex justify-end">
              <Button onClick={send} disabled={!projectId || busy}>
                {busy && <Loader2 className="size-4 animate-spin" />} Enviar
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
