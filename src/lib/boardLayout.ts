// Organiza un panel completo en formato mapa:
//  · centro: canal objetivo / referente (o el más conectado)
//  · alrededor (elipse horizontal): competidores, manteniendo su orden angular actual
//  · hacia fuera de cada canal: sus vídeos (por conexión o por canal), en bloque
//  · izquierda: notas y fórmulas de miniatura · derecha: ideas y bloques de estrategia
//  · arriba: tarjetas de resumen · abajo: vídeos sin canal en el panel
// Usa el tamaño real de cada tarjeta y una pasada final que separa lo que se solape.

export interface LNode {
  id: string;
  type?: string;
  data: Record<string, any>;
  position: { x: number; y: number };
  w: number;
  h: number;
}
export interface LEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  style?: Record<string, any>;
}
export interface LayoutFrame {
  id: string;
  type: 'frame';
  position: { x: number; y: number };
  data: { title: string; color: string; auto: true };
  width: number;
  height: number;
  zIndex: number;
}
export interface LayoutResult {
  positions: Map<string, { x: number; y: number }>;
  removeIds: string[];
  frames: LayoutFrame[];
  handles: Map<string, { sourceHandle: string; targetHandle: string }>;
  newEdges: LEdge[];
}

type Rect = { x: number; y: number; w: number; h: number };

const OLD_AUTO_FRAMES = new Set(['frame-head', 'frame-formulas', 'frame-ideas', 'frame-viral']);
export const isAutoFrame = (n: { id: string; type?: string; data?: any }) =>
  n.type === 'frame' && !n.data?.group && (n.data?.auto || OLD_AUTO_FRAMES.has(n.id) || /^frame-\d+$/.test(n.id) || n.id.startsWith('frame-auto-'));

/** Lado por el que debe salir/entrar una conexión según la dirección. */
export function sides(dx: number, dy: number) {
  return Math.abs(dx) * 0.7 > Math.abs(dy)
    ? dx > 0
      ? { sourceHandle: 'r', targetHandle: 'l' }
      : { sourceHandle: 'l', targetHandle: 'r' }
    : dy > 0
      ? { sourceHandle: 'b', targetHandle: 't' }
      : { sourceHandle: 't', targetHandle: 'b' };
}

/** Coloca elementos en rejilla: ancho de columna = el mayor de la columna, alto de fila = el mayor de la fila. */
function grid(items: LNode[], cols: number, x0: number, y0: number, gap = 40) {
  const pos = new Map<string, { x: number; y: number }>();
  if (!items.length) return { pos, rect: { x: x0, y: y0, w: 0, h: 0 } };
  const colW = Array.from({ length: cols }, (_, c) => Math.max(0, ...items.filter((_, i) => i % cols === c).map((n) => n.w)));
  const rows = Math.ceil(items.length / cols);
  const rowH = Array.from({ length: rows }, (_, r) => Math.max(0, ...items.slice(r * cols, r * cols + cols).map((n) => n.h)));
  items.forEach((n, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = x0 + colW.slice(0, c).reduce((a, b) => a + b + gap, 0);
    const y = y0 + rowH.slice(0, r).reduce((a, b) => a + b + gap, 0);
    pos.set(n.id, { x, y });
  });
  const w = colW.reduce((a, b) => a + b, 0) + gap * (cols - 1);
  const h = rowH.reduce((a, b) => a + b, 0) + gap * (rows - 1);
  return { pos, rect: { x: x0, y: y0, w, h } };
}

const overlap = (a: Rect, b: Rect, m: number) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
const halfExtent = (w: number, h: number, dx: number, dy: number) => (Math.abs(dx) * w) / 2 + (Math.abs(dy) * h) / 2;

export function layoutBoard(nodes: LNode[], edges: LEdge[]): LayoutResult {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const grouped = nodes.filter((n) => n.data?.group);
  const free = nodes.filter((n) => !n.data?.group && !isAutoFrame(n));
  const channels = free.filter((n) => n.type === 'channel');
  const videos = free.filter((n) => n.type === 'video');
  const notes = free.filter((n) => n.type === 'note' || n.type === 'text');
  const formulas = free.filter((n) => n.type === 'formula');
  const ideas = free.filter((n) => n.type === 'idea');
  const insights = free.filter((n) => n.type === 'insight');
  const positions = new Map<string, { x: number; y: number }>();
  const frames: LayoutFrame[] = [];
  const handles = new Map<string, { sourceHandle: string; targetHandle: string }>();
  const newEdges: LEdge[] = [];
  const removeIds = nodes.filter(isAutoFrame).map((n) => n.id);
  const rectOf = (id: string): Rect => {
    const n = byId.get(id)!;
    const p = positions.get(id) ?? n.position;
    return { x: p.x, y: p.y, w: n.w, h: n.h };
  };

  // ---------- Centro
  const degree = (id: string) => edges.filter((e) => e.source === id || e.target === id).length;
  const center =
    channels.find((n) => n.data.role === 'target') ?? channels.find((n) => n.data.role === 'reference') ?? [...channels].sort((a, b) => degree(b.id) - degree(a.id))[0];

  // ---------- Dueño de cada vídeo: por conexión con un canal o por su channelId
  const owner = new Map<string, string>();
  for (const v of videos) {
    const e = edges.find((e) => (e.target === v.id && byId.get(e.source)?.type === 'channel') || (e.source === v.id && byId.get(e.target)?.type === 'channel'));
    const ch = e ? (e.source === v.id ? e.target : e.source) : byId.has(`ch-${v.data.channelId}`) ? `ch-${v.data.channelId}` : undefined;
    if (ch) owner.set(v.id, ch);
  }
  const videosOf = (chId: string) => videos.filter((v) => owner.get(v.id) === chId).sort((a, b) => (b.data.score ?? 0) - (a.data.score ?? 0));
  const orphans = videos.filter((v) => !owner.has(v.id));

  const units: { rect: Rect; ids: string[]; fixed: boolean }[] = [];

  if (center) {
    positions.set(center.id, { x: -center.w / 2, y: -center.h / 2 });
    units.push({ rect: rectOf(center.id), ids: [center.id], fixed: true });
    // Vídeos del centro, debajo
    const cv = videosOf(center.id);
    if (cv.length) {
      const g = grid(cv, Math.min(4, cv.length), 0, 0, 24);
      const ox = -g.rect.w / 2;
      const oy = center.h / 2 + 80;
      for (const [id, p] of g.pos) positions.set(id, { x: p.x + ox, y: p.y + oy });
      units.push({ rect: { x: ox, y: oy, w: g.rect.w, h: g.rect.h }, ids: cv.map((v) => v.id), fixed: true });
    }

    // Competidores en su orden angular actual
    const c0 = { x: center.position.x + center.w / 2, y: center.position.y + center.h / 2 };
    const others = channels
      .filter((n) => n !== center)
      .map((n) => ({ n, a: Math.atan2(n.position.y + n.h / 2 - c0.y, n.position.x + n.w / 2 - c0.x) }))
      .sort((a, b) => a.a - b.a)
      .map((x) => x.n);
    const k = others.length;
    const RX = Math.max(950, 300 + k * 150);
    const RY = Math.max(680, 220 + k * 105);
    others.forEach((n, i) => {
      const ang = (i / k) * Math.PI * 2 - Math.PI / 2 + (k % 2 ? 0 : Math.PI / k);
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const cx = dx * RX;
      const cy = dy * RY;
      positions.set(n.id, { x: cx - n.w / 2, y: cy - n.h / 2 });
      units.push({ rect: rectOf(n.id), ids: [n.id], fixed: false });
      // Sus vídeos, en bloque hacia fuera
      const vs = videosOf(n.id);
      if (vs.length) {
        const g = grid(vs, Math.min(3, vs.length), 0, 0, 24);
        const dist = halfExtent(n.w, n.h, dx, dy) + 140 + halfExtent(g.rect.w, g.rect.h, dx, dy);
        const bx = cx + dx * dist - g.rect.w / 2;
        const by = cy + dy * dist - g.rect.h / 2;
        for (const [id, p] of g.pos) positions.set(id, { x: p.x + bx, y: p.y + by });
        units.push({ rect: { x: bx, y: by, w: g.rect.w, h: g.rect.h }, ids: vs.map((v) => v.id), fixed: false });
      }
      // Conexión centro → competidor si no existe
      if (!edges.some((e) => (e.source === center.id && e.target === n.id) || (e.target === center.id && e.source === n.id)))
        newEdges.push({ id: `e-auto-${center.id}-${n.id}`, source: center.id, target: n.id, style: { strokeDasharray: '6 6' } });
    });

    // Separar lo que se solape, empujando hacia fuera
    for (let it = 0; it < 120; it++) {
      let moved = false;
      for (let i = 0; i < units.length; i++)
        for (let j = i + 1; j < units.length; j++) {
          const A = units[i];
          const B = units[j];
          if (A.fixed && B.fixed) continue;
          if (!overlap(A.rect, B.rect, 50)) continue;
          moved = true;
          const ax = A.rect.x + A.rect.w / 2;
          const ay = A.rect.y + A.rect.h / 2;
          const bx = B.rect.x + B.rect.w / 2;
          const by = B.rect.y + B.rect.h / 2;
          // El que está más lejos del centro sale hacia fuera
          const outer = Math.hypot(bx, by) >= Math.hypot(ax, ay) ? B : A;
          const mover = outer.fixed ? (outer === A ? B : A) : outer;
          const mx = mover.rect.x + mover.rect.w / 2;
          const my = mover.rect.y + mover.rect.h / 2;
          const len = Math.hypot(mx, my) || 1;
          const step = 60;
          const sx = (mx / len) * step;
          const sy = (my / len) * step;
          mover.rect.x += sx;
          mover.rect.y += sy;
          for (const id of mover.ids) {
            const p = positions.get(id)!;
            positions.set(id, { x: p.x + sx, y: p.y + sy });
          }
        }
      if (!moved) break;
    }
  }

  // ---------- Caja del mapa central
  const ringRects = units.map((u) => u.rect);
  const B = ringRects.length
    ? {
        minX: Math.min(...ringRects.map((r) => r.x)),
        minY: Math.min(...ringRects.map((r) => r.y)),
        maxX: Math.max(...ringRects.map((r) => r.x + r.w)),
        maxY: Math.max(...ringRects.map((r) => r.y + r.h)),
      }
    : { minX: 0, minY: 0, maxX: 0, maxY: 0 };

  const PAD = 40;
  const addFrame = (key: string, title: string, color: string, rect: Rect) => {
    if (!rect.w) return;
    frames.push({ id: `frame-auto-${key}`, type: 'frame', position: { x: rect.x - PAD, y: rect.y - PAD - 10 }, data: { title, color, auto: true }, width: rect.w + PAD * 2, height: rect.h + PAD * 2 + 10, zIndex: -1 });
  };
  const place = (items: LNode[], cols: number, x0: number, y0: number) => {
    const g = grid(items, cols, x0, y0);
    for (const [id, p] of g.pos) positions.set(id, p);
    return g.rect;
  };
  const measure = (items: LNode[], cols: number) => grid(items, cols, 0, 0).rect;
  const GAP = 260;

  // ---------- Izquierda: notas y fórmulas
  let leftY = B.minY;
  for (const [key, title, color, items, cols] of [
    ['notes', 'Notas', '#c98500', notes, 2],
    ['formulas', 'Fórmulas de miniatura', '#9085e9', formulas, 2],
  ] as const) {
    if (!items.length) continue;
    const m = measure([...items], cols);
    const r = place([...items], cols, B.minX - GAP - m.w, leftY);
    addFrame(key, title, color, r);
    leftY += r.h + 160;
  }

  // ---------- Derecha: ideas y bloques agrupados (estrategia IA)
  let rightX = B.maxX + GAP;
  if (ideas.length) {
    const r = place(ideas, 2, rightX, B.minY);
    addFrame('ideas', `Ideas de vídeo (${ideas.length})`, '#199e70', r);
    rightX = r.x + r.w + GAP;
  }
  const groups = new Map<string, LNode[]>();
  for (const n of grouped) groups.set(n.data.group, [...(groups.get(n.data.group) ?? []), n]);
  let groupY = B.minY;
  for (const list of groups.values()) {
    const minX = Math.min(...list.map((n) => n.position.x));
    const minY = Math.min(...list.map((n) => n.position.y));
    const maxY = Math.max(...list.map((n) => n.position.y + n.h));
    for (const n of list) positions.set(n.id, { x: n.position.x - minX + rightX, y: n.position.y - minY + groupY });
    groupY += maxY - minY + 200;
  }

  // ---------- Arriba: resúmenes · Abajo: vídeos sueltos
  if (insights.length) {
    const m = measure(insights, insights.length);
    const r = place(insights, insights.length, (B.minX + B.maxX) / 2 - m.w / 2, B.minY - 220 - m.h);
    addFrame('insights', 'Resumen', '#8fbcf3', r);
  }
  if (orphans.length) {
    const cols = Math.min(6, orphans.length);
    const m = measure(orphans, cols);
    const r = place(orphans, cols, (B.minX + B.maxX) / 2 - m.w / 2, B.maxY + 220);
    addFrame('orphans', 'Otros vídeos', '#d55181', r);
  }

  // ---------- Conexiones: salir por el lado que mira al destino
  const centerOf = (id: string) => {
    const n = byId.get(id);
    if (!n) return null;
    const p = positions.get(id) ?? n.position;
    return { x: p.x + n.w / 2, y: p.y + n.h / 2 };
  };
  for (const e of [...edges, ...newEdges]) {
    if (!positions.has(e.source) && !positions.has(e.target)) continue;
    const a = centerOf(e.source);
    const b = centerOf(e.target);
    if (a && b) handles.set(e.id, sides(b.x - a.x, b.y - a.y));
  }
  for (const e of newEdges) Object.assign(e, handles.get(e.id));

  return { positions, removeIds, frames, handles, newEdges };
}
