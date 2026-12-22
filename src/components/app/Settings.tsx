import { useEffect, useState } from 'react';
import { ArrowDownToLine, Compass, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { num } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/app/shared';
import { cn } from '@/lib/utils';
import { applyTheme, isTheme, type Theme } from '@/lib/theme';

export default function Settings() {
  const [s, setS] = useState<any>(null);
  const [key, setKey] = useState('');
  const [rpm, setRpm] = useState(3);
  const [update, setUpdate] = useState<{ latest: string | null; newer: boolean; url: string | null } | null>(null);
  const [checking, setChecking] = useState(false);
  const load = () =>
    fetch('/api/status')
      .then((r) => r.json())
      .then((x) => {
        setS(x);
        setRpm(x.defaultRpm);
      });
  useEffect(() => {
    load();
  }, []);

  async function save(body: any, msg: string) {
    const r = await api('/api/settings', { body });
    toast.success(r.cleared ? `${msg} (${r.cleared} respuestas)` : msg);
    setKey('');
    load();
  }

  async function replayTour() {
    await api('/api/setup/tour-start', { body: {} });
    sessionStorage.setItem('ns-tour-step', '0');
    location.href = '/';
  }

  async function checkUpdate() {
    setChecking(true);
    try {
      setUpdate(await api('/api/update?force=1'));
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Ajustes" />
      <Appearance current={s && isTheme(s.theme) ? s.theme : 'dark'} />
      {s?.desktop && (
        <Card>
          <CardHeader>
            <CardTitle>Versión {s.version}</CardTitle>
            {s.updates && (
              <CardDescription>
                La app avisa en la barra lateral cuando hay una versión nueva. Para actualizar, descarga el instalador y arrastra la app a Aplicaciones: tus datos y claves se conservan.
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            {s.updates && (
              <Button variant="outline" onClick={checkUpdate} disabled={checking}>
                {checking && <Loader2 className="size-4 animate-spin" />} Buscar actualizaciones
              </Button>
            )}
            {update &&
              (update.newer && update.url ? (
                <a href={update.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-[#3987e5] hover:underline">
                  <ArrowDownToLine className="size-4" /> Descargar la versión {update.latest}
                </a>
              ) : (
                <span className="text-sm text-muted-foreground">{update.latest ? 'Tienes la última versión.' : 'No se ha podido comprobar (sin conexión o aún no hay versiones publicadas).'}</span>
              ))}
            <a href="/bienvenida" className="ml-auto text-sm text-[#3987e5] hover:underline">
              Tutorial de configuración
            </a>
          </CardContent>
        </Card>
      )}
      <Card data-tour="tour-replay">
        <CardHeader>
          <CardTitle>Tour de la app</CardTitle>
          <CardDescription>Un recorrido de un minuto por las secciones: qué hace cada una y por dónde empezar.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={replayTour}>
            <Compass className="size-4" /> Ver el tour otra vez
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>YouTube Data API v3</CardTitle>
          <CardDescription>
            Estado: {s?.hasYoutubeKey ? <span className="text-good">conectada (desde {s.keySource})</span> : <span className="text-bad">sin clave</span>}. {s?.desktop ? 'Se guarda solo en este ordenador.' : <>La clave de Ajustes tiene prioridad sobre la de <code>.env</code>. Se guarda solo en tu ordenador.</>}{' '}<a href="/bienvenida" className="text-[#3987e5] hover:underline">¿Cómo se consigue?</a>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Input type="password" placeholder="AIza…" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
          <Button disabled={!key} onClick={() => save({ youtubeApiKey: key }, 'Clave guardada')}>
            Guardar
          </Button>
          {!s?.desktop && (
            <Button variant="ghost" onClick={() => save({ youtubeApiKey: '' }, 'Se usará la clave de .env')}>
              Usar .env
            </Button>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Estimación de ingresos</CardTitle>
          <CardDescription>RPM por defecto (USD por 1.000 vistas de vídeos largos). En español suele estar entre $1 y $4; finanzas o tecnología en inglés, $10 o más.</CardDescription>
        </CardHeader>
        <CardContent className="flex items-end gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="rpm">RPM ($)</Label>
            <Input id="rpm" type="number" step="0.5" min="0" className="w-32" value={rpm} onChange={(e) => setRpm(+e.target.value)} />
          </div>
          <Button variant="secondary" onClick={() => save({ defaultRpm: rpm }, 'RPM guardado')}>
            Guardar
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>IA con tu suscripción de Claude</CardTitle>
          <CardDescription>
            Opcional. Las funciones de IA usan Claude Code (<code>claude -p</code>) con la sesión de tu plan, sin API key. La app no ve ni guarda tus credenciales de Claude.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Estado:{' '}
            {!s?.claude ? (
              <span className="text-bad">Claude Code no está instalado en este ordenador.</span>
            ) : s.claudeSession ? (
              <span className="text-good">Claude Code instalado y con la sesión iniciada.</span>
            ) : (
              <span className="text-warn">Claude Code instalado, pero sin sesión.</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {s?.claudeSession ? (
              <>
                Para cambiar de cuenta, ejecuta <code>claude auth login</code> en una terminal.
              </>
            ) : (
              <>
                Sigue el{' '}
                <a href="/bienvenida" className="text-[#3987e5] hover:underline">
                  tutorial de configuración
                </a>
                : instala Claude Code y ejecuta <code>claude auth login</code>.
              </>
            )}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Base de datos</CardTitle>
          <CardDescription>
            {s?.db?.kind === 'postgres' ? 'Postgres (DATABASE_URL).' : s?.desktop ? 'Postgres embebido (PGlite) en la carpeta de la app.' : 'Postgres embebido (PGlite) en data/pg.'} Canales, vídeos, búsquedas y paneles se guardan aquí, así que las visitas repetidas no gastan cuota.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {s?.db && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ['Canales', s.db.channels],
                ['Vídeos', s.db.videos],
                ['Búsquedas', s.db.searches],
                ['Respuestas en caché', s.db.cache],
                ['Tamaño', `${num(s.db.bytes)}B`],
              ].map(([l, v]) => (
                <div key={l} className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">{l}</div>
                  <div className="text-lg font-semibold tabular-nums">{typeof v === 'number' ? num(v) : v}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center gap-3">
            <Button variant="outline" onClick={() => save({ clearCache: true }, 'Caché de búsquedas vaciada')}>
              Vaciar caché de búsquedas
            </Button>
            <span className="text-xs text-muted-foreground">No borra canales, vídeos ni paneles.</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

const THEME_OPTIONS: { id: Theme; label: string; dark: boolean; split?: boolean }[] = [
  { id: 'dark', label: 'Oscuro', dark: true },
  { id: 'light', label: 'Claro', dark: false },
  { id: 'system', label: 'Sistema', dark: true, split: true },
];

/** Apariencia: se aplica al momento y se guarda en Ajustes para las próximas páginas. */
function Appearance({ current }: { current: Theme }) {
  const [theme, setTheme] = useState<Theme>(current);
  useEffect(() => setTheme(current), [current]);
  async function pick(t: Theme) {
    setTheme(t);
    applyTheme(t);
    await api('/api/settings', { body: { theme: t } });
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Apariencia</CardTitle>
        <CardDescription>Elige cómo se ve la app. «Sistema» sigue el modo claro u oscuro de tu ordenador.</CardDescription>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="Modo" className="grid grid-cols-3 gap-3">
          {THEME_OPTIONS.map((o) => {
            const on = theme === o.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pick(o.id)}
                className={cn('flex flex-col gap-2.5 rounded-xl border-2 p-2.5 text-left transition-colors', on ? 'border-[#3987e5]' : 'border-border hover:border-foreground/25')}
              >
                <ThemePreview dark={o.dark} split={o.split} />
                <span className="flex items-center gap-2 px-1 text-sm font-medium">
                  <span className={cn('size-3.5 shrink-0 rounded-full', on ? 'border-4 border-[#3987e5]' : 'border-[1.5px] border-muted-foreground')} />
                  {o.label}
                </span>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function ThemePreview({ dark, split }: { dark: boolean; split?: boolean }) {
  const c = dark ? { bg: '#121215', nav: '#1b1b1f', card: '#26262c', line: '#52525b' } : { bg: '#f6f6f7', nav: '#ffffff', card: '#e4e4e7', line: '#a1a1aa' };
  return (
    <span aria-hidden className="flex h-[72px] overflow-hidden rounded-lg border" style={{ background: c.bg }}>
      <span className="w-1/4" style={{ background: split ? '#ffffff' : c.nav }} />
      <span className="flex flex-1 flex-col gap-1.5 p-2.5">
        <span className="h-1.5 w-1/2 rounded-full" style={{ background: c.line }} />
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-[18px] flex-1 rounded" style={{ background: c.card }} />
          ))}
        </span>
        <span className="h-1.5 w-4/5 rounded-full bg-[#3987e5]" />
      </span>
    </span>
  );
}
