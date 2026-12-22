import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Compass, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Tour guiado de la app: oscurece la pantalla, ilumina con un borde naranja la parte de la que habla
 * y explica para qué sirve, sección por sección. Sale una sola vez, después del onboarding de una
 * instalación nueva (ajuste «tour» = 'pending'); se puede saltar y repetir desde Ajustes.
 * Recorre varias páginas: el paso en curso se guarda en sessionStorage al cambiar de página.
 */

interface Step {
  /** Página donde se enseña el paso */
  path: string;
  /** Selector del elemento que se ilumina; sin él, la tarjeta sale en el centro */
  target?: string;
  title: string;
  body: ReactNode;
  /** Ejemplos que se escriben solos en una caja de búsqueda de muestra */
  examples?: string[];
  examplePlaceholder?: string;
}

const STEPS: Step[] = [
  {
    path: '/',
    title: 'Te enseño NicheStats en un minuto',
    body: (
      <>
        Vamos a recorrer las secciones en el orden en que las usarás: <b>buscar un nicho</b>, <b>estudiar canales</b>, <b>montar paneles de competencia</b> y <b>organizar tu contenido</b>.
        <br />
        Puedes saltarlo cuando quieras con <Kbd>Esc</Kbd> y moverte con las flechas <Kbd>←</Kbd> <Kbd>→</Kbd>.
      </>
    ),
  },
  {
    path: '/',
    target: '[data-tour="nav"]',
    title: 'Tu menú',
    body: 'Desde aquí vas a cada herramienta: Proyectos, Niche Finder, Analizar canal y Paneles. Ajustes está abajo del todo.',
  },
  {
    path: '/',
    target: '[data-tour="home"]',
    title: 'Tus canales de un vistazo',
    body: (
      <>
        Inicio te resume cómo van <b>tus canales</b> en los últimos 7, 28 o 90 días: vistas de los vídeos nuevos, suscriptores ganados y outliers. Salen de los
        canales que vinculas a tus <b>proyectos</b>.
      </>
    ),
  },
  {
    path: '/',
    target: '[data-tour="quota"]',
    title: 'Tu cuota de YouTube',
    body: (
      <>
        Google te da <b>10.000 unidades gratis al día</b>. Buscar un nicho cuesta unas 100-200 y analizar un canal unas 8. Todo lo que se descarga se guarda: volver a abrirlo no gasta nada.
      </>
    ),
  },
  {
    path: '/niche',
    target: '[data-tour="niche-search"]',
    title: 'Niche Finder: busca un tema',
    body: (
      <>
        Escribe el tema como lo buscaría tu público. Te da una <b>nota de 0 a 100</b> con la demanda, la competencia y si los <b>canales pequeños</b> consiguen viralizar, más sus vídeos outlier, los canales y las palabras clave.
      </>
    ),
    examples: ['historia de Roma', 'true crime España', 'misterios sin resolver', 'finanzas personales'],
    examplePlaceholder: 'Ej: historia militar…',
  },
  {
    path: '/niche',
    target: '[data-tour="niche-chips"]',
    title: '¿Sin ideas? Nichos rápidos',
    body: 'Pulsa uno y se busca al momento con los filtros de abajo. Es la forma más rápida de comparar varios nichos.',
  },
  {
    path: '/niche',
    target: '[data-tour="niche-filters"]',
    title: 'Filtros y coste',
    body: (
      <>
        Elige <b>vídeos largos o Shorts</b>, desde cuándo, idioma y región. A la derecha ves cuántas unidades gastará la búsqueda; repetirla en 24 h es gratis.
      </>
    ),
  },
  {
    path: '/niche',
    target: '[data-tour="daily-outliers"]',
    title: 'Outliers del día',
    body: (
      <>
        Cada día, los vídeos de los últimos 3 días que están explotando en <b>canales faceless</b>. Un <b>outlier</b> es un vídeo con muchas más vistas de las que le tocarían por los suscriptores de su canal: la mejor pista de qué funciona ahora.
      </>
    ),
  },
  {
    path: '/channel',
    target: '[data-tour="channel-search"]',
    title: 'Analiza tu canal o el de la competencia',
    body: (
      <>
        Pega la URL o el @ de un canal. Verás sus <b>outliers</b>, qué <b>temas y duraciones</b> le funcionan, <b>cuándo publica</b> y sus palabras clave. Se guarda: la próxima vez se abre al instante.
      </>
    ),
    examples: ['@tucanal', 'https://youtube.com/@competidor'],
    examplePlaceholder: '@canal',
  },
  {
    path: '/boards',
    target: '[data-tour="boards-new"]',
    title: 'Paneles de competencia',
    body: 'Un lienzo infinito, tipo Miro: pon tu canal en el centro, añade a tus competidores, sus outliers y tus notas, y pide a la IA un análisis de dónde tirar. La app vigila esos canales y te avisa de lo que publican.',
  },
  {
    path: '/boards',
    target: '[data-tour="boards-idea"]',
    title: 'O deja que la IA monte el panel',
    body: 'Describe tu idea de canal y elige largos o Shorts: busca la competencia que de verdad encaja, estudia sus miniaturas y te propone fórmulas e ideas de vídeo.',
  },
  {
    path: '/projects',
    target: '[data-tour="projects-new"]',
    title: 'Proyectos: tu canal, organizado',
    body: (
      <>
        Un proyecto por canal con un <b>Kanban</b> de todo tu contenido (idea → guion → edición → publicado), <b>ideas con IA</b> a partir de lo que funciona en tu canal y tu competencia, y tus estilos de miniatura.
      </>
    ),
  },
  {
    path: '/settings',
    target: '[data-tour="tour-replay"]',
    title: 'Ajustes',
    body: 'Aquí cambias tus claves de YouTube y Claude y el RPM con el que se estiman los ingresos. Y si quieres repasar este tour, lo tienes aquí.',
  },
  {
    path: '/settings',
    title: '¡Listo para empezar!',
    body: 'Un buen primer paso: busca en el Niche Finder dos o tres temas que te gusten y compara sus notas. Cuando tengas uno, analiza a sus mejores canales y móntalos en un panel.',
  },
];

const KEY = 'ns-tour-step';
const PAD = 8; // margen del foco alrededor del elemento
const CARD_W = 380;
const GAP = 18;

const norm = (p: string) => p.replace(/\/+$/, '') || '/';

export default function Tour() {
  const [active, setActive] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [cardH, setCardH] = useState(240);
  const [view, setView] = useState({ w: 1280, h: 800 });
  const card = useRef<HTMLDivElement>(null);
  const step = STEPS[i];

  // ¿Toca enseñarlo? Solo si el servidor dice que está pendiente.
  useEffect(() => {
    fetch('/api/setup/tour')
      .then((r) => r.json())
      .then((r: { pending?: boolean }) => {
        if (!r.pending) return sessionStorage.removeItem(KEY);
        const saved = Math.min(STEPS.length - 1, Math.max(0, Number(sessionStorage.getItem(KEY) ?? 0) || 0));
        if (norm(STEPS[saved].path) !== norm(location.pathname)) {
          sessionStorage.setItem(KEY, String(saved));
          location.href = STEPS[saved].path;
          return;
        }
        setI(saved);
        setActive(true);
      })
      .catch(() => {});
  }, []);

  // Busca el elemento del paso (puede tardar en aparecer mientras la página carga sus datos),
  // lo centra en pantalla y sigue su posición mientras dure el paso.
  useEffect(() => {
    if (!active) return;
    // Sin elemento: tarjeta en el centro. Con elemento, el foco se queda donde estaba hasta encontrarlo y se desliza.
    if (!step.target) return setRect(null);
    let el: Element | null = null;
    let raf = 0;
    let tries = 0;
    let scrolled = false;
    const tick = () => {
      el = el?.isConnected ? el : document.querySelector(step.target!);
      const r = el?.getBoundingClientRect();
      if (el && r && r.width > 0 && r.height > 0) {
        if (!scrolled) {
          scrolled = true;
          const off = r.top < 0 || r.bottom > window.innerHeight;
          if (off) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        setRect((prev) => (prev && Math.abs(prev.x - r.left) < 0.5 && Math.abs(prev.y - r.top) < 0.5 && Math.abs(prev.w - r.width) < 0.5 && Math.abs(prev.h - r.height) < 0.5 ? prev : { x: r.left, y: r.top, w: r.width, h: r.height }));
      } else if (++tries > 240) {
        return setRect(null); // ~4 s sin encontrarlo (p. ej. oculto en pantallas pequeñas): tarjeta en el centro
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, i]);

  useLayoutEffect(() => {
    const upd = () => setView({ w: window.innerWidth, h: window.innerHeight });
    upd();
    window.addEventListener('resize', upd);
    return () => window.removeEventListener('resize', upd);
  }, []);

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight);
  });

  const finish = useCallback((then?: string) => {
    sessionStorage.removeItem(KEY);
    setLeaving(true);
    fetch('/api/setup/tour-done', { method: 'POST' }).catch(() => {});
    setTimeout(() => {
      setActive(false);
      setLeaving(false);
      if (then) location.href = then;
    }, 280);
  }, []);

  const go = useCallback(
    (n: number) => {
      if (n < 0) return;
      if (n >= STEPS.length) return finish();
      if (norm(STEPS[n].path) !== norm(location.pathname)) {
        sessionStorage.setItem(KEY, String(n));
        setLeaving(true);
        setTimeout(() => (location.href = STEPS[n].path), 220);
        return;
      }
      sessionStorage.setItem(KEY, String(n));
      setI(n);
    },
    [finish],
  );

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') go(i + 1);
      else if (e.key === 'ArrowLeft') go(i - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, i, go, finish]);

  if (!active) return null;

  // Foco (con margen) y posición de la tarjeta: a la derecha, debajo, encima o a la izquierda, lo que quepa
  const spot = rect && { x: rect.x - PAD, y: rect.y - PAD, w: rect.w + PAD * 2, h: rect.h + PAD * 2 };
  const cardW = Math.min(CARD_W, view.w - 32);
  let left = (view.w - cardW) / 2;
  let top = (view.h - cardH) / 2;
  if (spot) {
    const clampY = (y: number) => Math.min(Math.max(16, y), view.h - cardH - 16);
    const clampX = (x: number) => Math.min(Math.max(16, x), view.w - cardW - 16);
    if (spot.x + spot.w + GAP + cardW + 16 <= view.w) {
      left = spot.x + spot.w + GAP;
      top = clampY(spot.y);
    } else if (spot.y + spot.h + GAP + cardH + 16 <= view.h) {
      top = spot.y + spot.h + GAP;
      left = clampX(spot.x);
    } else if (spot.y - GAP - cardH >= 16) {
      top = spot.y - GAP - cardH;
      left = clampX(spot.x);
    } else if (spot.x - GAP - cardW >= 16) {
      left = spot.x - GAP - cardW;
      top = clampY(spot.y);
    } else {
      top = view.h - cardH - 16;
      left = clampX(spot.x);
    }
  }
  const last = i === STEPS.length - 1;
  const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div className={cn('fixed inset-0 z-[200] transition-opacity duration-300', leaving ? 'opacity-0' : 'animate-in fade-in-0 opacity-100')}>
      {/* Capa que bloquea los clics mientras dura el tour */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      {/* Foco: un hueco con bordes redondeados y el resto de la pantalla oscurecido */}
      <div
        aria-hidden
        className="pointer-events-none absolute rounded-[14px]"
        style={{
          left: spot ? spot.x : view.w / 2,
          top: spot ? spot.y : view.h / 2,
          width: spot ? spot.w : 0,
          height: spot ? spot.h : 0,
          boxShadow: '0 0 0 200vmax rgba(6, 6, 9, 0.74)',
          transition: `left 500ms ${ease}, top 500ms ${ease}, width 500ms ${ease}, height 500ms ${ease}`,
        }}
      >
        {spot && <div className="tour-glow absolute inset-0 rounded-[14px]" />}
      </div>

      {/* Tarjeta del paso */}
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        className="absolute overflow-hidden rounded-2xl border border-white/10 bg-popover/95 text-sm shadow-2xl shadow-black/60 backdrop-blur-xl"
        style={{ width: cardW, left, top, transition: `left 500ms ${ease}, top 500ms ${ease}` }}
      >
        <div className="h-1 bg-white/5">
          <div className="h-full bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] transition-[width] duration-500" style={{ width: `${((i + 1) / STEPS.length) * 100}%` }} />
        </div>
        <div key={i} className="animate-in fade-in-0 slide-in-from-bottom-1 space-y-3 p-5 duration-300">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Compass className="size-3.5 text-[#ff5a1f]" /> Paso {i + 1} de {STEPS.length}
            </span>
            <button className="rounded-md p-1 hover:bg-white/5 hover:text-foreground" onClick={() => finish()} aria-label="Cerrar el tour">
              <X className="size-3.5" />
            </button>
          </div>
          <h2 id="tour-title" className="text-base font-semibold leading-snug">
            {step.title}
          </h2>
          <div className="leading-relaxed text-muted-foreground [&_b]:font-medium [&_b]:text-foreground">{step.body}</div>
          {step.examples && <TypingDemo examples={step.examples} placeholder={step.examplePlaceholder} />}
          <div className="flex items-center gap-2 pt-1">
            {!last && (
              <button className="mr-auto text-xs text-muted-foreground hover:text-foreground hover:underline" onClick={() => finish()}>
                Saltar tour
              </button>
            )}
            {i > 0 && (
              <Button variant="ghost" size="sm" onClick={() => go(i - 1)} className={cn(last && 'mr-auto')}>
                <ArrowLeft className="size-3.5" /> Atrás
              </Button>
            )}
            {last ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => finish()}>
                  Cerrar
                </Button>
                <Button size="sm" className="bg-[#ff5a1f] text-white hover:bg-[#ff6a33]" onClick={() => finish('/niche')}>
                  Ir al Niche Finder <ArrowRight className="size-3.5" />
                </Button>
              </>
            ) : (
              <Button size="sm" className="bg-[#ff5a1f] text-white hover:bg-[#ff6a33]" onClick={() => go(i + 1)}>
                {i === 0 ? 'Empezar' : 'Siguiente'} <ArrowRight className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Caja de búsqueda de muestra que escribe y borra ejemplos (no busca nada ni gasta cuota). */
function TypingDemo({ examples, placeholder }: { examples: string[]; placeholder?: string }) {
  const [text, setText] = useState('');
  useEffect(() => {
    let n = 0;
    let pos = 0;
    let deleting = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const word = examples[n % examples.length];
      if (!deleting) {
        pos++;
        setText(word.slice(0, pos));
        if (pos >= word.length) {
          deleting = true;
          t = setTimeout(tick, 1400);
          return;
        }
        t = setTimeout(tick, 55 + Math.random() * 45);
      } else {
        pos--;
        setText(word.slice(0, pos));
        if (pos <= 0) {
          deleting = false;
          n++;
          t = setTimeout(tick, 350);
          return;
        }
        t = setTimeout(tick, 28);
      }
    };
    t = setTimeout(tick, 500);
    return () => clearTimeout(t);
  }, [examples]);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-background/60 px-3 py-2">
        <Search className="size-3.5 shrink-0 text-muted-foreground" />
        <span className={cn('min-w-0 flex-1 truncate', !text && 'text-muted-foreground')}>
          {text || placeholder}
          <span className="tour-caret ml-px inline-block h-[1.05em] w-[1.5px] translate-y-[2px] bg-[#ff5a1f]" />
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">Ejemplos de lo que puedes escribir</p>
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-px font-sans text-[11px] text-foreground">{children}</kbd>;
}
