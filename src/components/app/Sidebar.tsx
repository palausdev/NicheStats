import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDownToLine, Compass, FolderKanban, LayoutDashboard, LineChart, Settings, Sparkles, SquareKanban } from 'lucide-react';
import { cn } from '@/lib/utils';
import { num } from '@/lib/format';
import { Progress } from '@/components/ui/progress';

// Cada herramienta tiene su color (paleta de gráficas validada); Ajustes va abajo y sin color
const NAV = [
  { href: '/', label: 'Inicio', icon: LayoutDashboard, color: '#3987e5' },
  { href: '/projects', label: 'Proyectos', icon: FolderKanban, color: '#9085e9' },
  { href: '/niche', label: 'Niche Finder', icon: Compass, color: '#199e70' },
  { href: '/channel', label: 'Analizar canal', icon: LineChart, color: '#d95926' },
  { href: '/boards', label: 'Paneles', icon: SquareKanban, color: '#d55181' },
];

interface Status {
  desktop?: boolean;
  version?: string | null;
  hasYoutubeKey: boolean;
  claude: boolean;
  claudeSession: boolean;
  quota: { used: number; limit: number };
}

export default function Sidebar({ path, compact }: { path: string; compact?: boolean }) {
  // compact: solo iconos (paneles). Si no, solo iconos en pantallas estrechas y completa desde lg.
  const label = compact ? 'sr-only' : 'sr-only lg:not-sr-only';
  const [s, setS] = useState<Status | null>(null);
  const [update, setUpdate] = useState<{ latest: string; url: string } | null>(null);
  useEffect(() => {
    const load = () => fetch('/api/status').then((r) => r.json()).then(setS).catch(() => {});
    load();
    window.addEventListener('quota:refresh', load);
    return () => window.removeEventListener('quota:refresh', load);
  }, []);
  // App de escritorio: aviso cuando hay una versión publicada más nueva que la instalada
  useEffect(() => {
    if (!s?.desktop) return;
    fetch('/api/update')
      .then((r) => r.json())
      .then((u) => u.newer && u.url && setUpdate({ latest: u.latest, url: u.url }))
      .catch(() => {});
  }, [s?.desktop]);
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
  const used = s?.quota.used ?? 0;
  const limit = s?.quota.limit ?? 10000;

  return (
    <aside data-app-sidebar className={cn('sticky top-0 flex h-screen shrink-0 flex-col border-r bg-sidebar px-2 py-4', compact ? 'w-14' : 'w-14 lg:w-60 lg:px-3')}>
      <a href="/" className="mb-6 flex items-center gap-2.5 px-1">
        <img src="/favicon.svg" alt="" className="size-8" />
        <div className={cn('leading-tight', label)}>
          <div className="font-semibold tracking-tight">Niche<span className="text-[#ff5a1f]">Stats</span></div>
          <div className="text-[11px] text-muted-foreground">{s?.desktop && s.version ? `versión ${s.version}` : 'beta local · YouTube'}</div>
        </div>
      </a>
      <nav data-tour="nav" className="flex flex-col gap-0.5">
        {NAV.map(({ href, label: text, icon: Icon, color }) => (
          <NavLink key={href} href={href} text={text} active={active(href)} labelClass={label} icon={<Icon className="size-[18px] shrink-0" style={{ color }} />} />
        ))}
      </nav>
      <div className="mt-auto mb-3">
        <NavLink href="/settings" text="Ajustes" active={active('/settings')} labelClass={label} icon={<Settings className="size-[18px] shrink-0" />} />
      </div>
      {update && (
        <a
          href={update.url}
          target="_blank"
          rel="noreferrer"
          title={`Nueva versión ${update.latest}: descárgala`}
          className="mb-3 flex items-center gap-2 rounded-xl border border-[#3987e5]/50 bg-[#3987e5]/15 p-2.5 text-xs text-foreground hover:bg-[#3987e5]/25"
        >
          <ArrowDownToLine className="size-4 shrink-0 text-[#3987e5]" />
          <span className={cn('leading-tight', label)}>
            <b>Versión {update.latest} disponible</b>
            <br />
            <span className="text-muted-foreground">Descárgala e instálala encima</span>
          </span>
        </a>
      )}
      <div data-tour="quota" className={cn('space-y-3 rounded-xl border bg-card/60 p-3 text-xs', compact ? 'hidden' : 'hidden lg:block')}>
        <div>
          <div className="mb-1.5 flex justify-between text-muted-foreground">
            <span>Cuota API hoy</span>
            <span className="tabular-nums text-foreground">
              {num(used)} / {num(limit)}
            </span>
          </div>
          <Progress value={Math.min(100, (used / limit) * 100)} className="h-1.5" />
          <div className="mt-1.5 text-[11px] text-muted-foreground">Búsqueda = 100 · análisis de canal ≈ 8</div>
        </div>
        {/* Solo se avisa cuando falta algo: si todo está conectado, menos ruido */}
        {s && (!s.hasYoutubeKey || !s.claude || !s.claudeSession) && (
          <div className="flex flex-col gap-1">
            {!s.hasYoutubeKey && <Dot ok={false} label="Falta YouTube API key" />}
            {(!s.claude || !s.claudeSession) && <Dot ok={false} label={!s.claude ? 'IA: falta Claude Code (opcional)' : 'IA: inicia sesión en Claude Code (opcional)'} icon />}
          </div>
        )}
      </div>
    </aside>
  );
}

function Dot({ ok, label, icon }: { ok?: boolean; label: string; icon?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-muted-foreground">
      {icon ? <Sparkles className={cn('size-3', ok ? 'text-good' : 'text-muted-foreground')} /> : <span className={cn('size-2 rounded-full', ok ? 'bg-[#0ca30c]' : ok === false ? 'bg-[#d03b3b]' : 'bg-muted')} />}
      <span>{label}</span>
    </div>
  );
}

function NavLink({ href, text, icon, active, labelClass }: { href: string; text: string; icon: ReactNode; active: boolean; labelClass: string }) {
  return (
    <a
      href={href}
      title={text}
      className={cn(
        'flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground',
        active && 'bg-sidebar-accent font-medium text-foreground',
      )}
    >
      {icon}
      <span className={labelClass}>{text}</span>
    </a>
  );
}
