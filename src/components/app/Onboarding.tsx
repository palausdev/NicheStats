import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, Check, CheckCircle2, Copy, ExternalLink, KeyRound, Loader2, Sparkles, Terminal, CirclePlay as Youtube } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Status {
  desktop: boolean;
  hasYoutubeKey: boolean;
  claude: boolean;
  claudeSession: boolean;
  claudeBin: string | null;
}

const STEPS = ['Bienvenida', 'YouTube', 'Claude', 'Listo'];

/** Configuración inicial: clave de YouTube y (opcional) suscripción de Claude, con tutorial paso a paso. */
export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [s, setS] = useState<Status | null>(null);
  const load = () =>
    fetch('/api/status')
      .then((r) => r.json())
      .then(setS)
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);
  // En el paso de Claude se vuelve a mirar cada pocos segundos: así detecta Claude Code recién instalado y la sesión recién iniciada
  useEffect(() => {
    if (step !== 2) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [step]);

  async function finish() {
    await api('/api/setup/done', { body: {} });
    location.href = '/';
  }

  return (
    <div className="flex min-h-screen items-start justify-center px-6 py-12">
      <div className="w-full max-w-2xl space-y-6">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {STEPS.map((l, i) => (
            <div key={l} className="flex items-center gap-2">
              <span className={cn('flex size-6 items-center justify-center rounded-full border text-[11px] font-semibold', i < step ? 'border-[#199e70] bg-[#199e70] text-white' : i === step ? 'border-primary text-foreground' : 'border-muted-foreground/30')}>
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className={cn(i === step && 'text-foreground')}>{l}</span>
              {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-muted-foreground/30" />}
            </div>
          ))}
        </div>

        {step === 0 && (
          <Panel icon={<Sparkles className="size-6 text-[#3987e5]" />} title="Bienvenido a NicheStats">
            <p>Encuentra nichos de YouTube faceless, analiza canales y sus vídeos outlier, monta paneles de competencia y planifica tu contenido.</p>
            <p>Antes de empezar, conecta esto. Solo se hace una vez:</p>
            <ul className="space-y-2">
              <li className="flex gap-2">
                <Youtube className="mt-0.5 size-4 shrink-0 text-bad" />
                <span>
                  <b>Una clave de YouTube</b> (obligatoria y gratis): la app la usa para leer canales y vídeos. Te da 10.000 unidades al día, suficiente para unas 90 búsquedas.
                </span>
              </li>
              <li className="flex gap-2">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-[#d97757]" />
                <span>
                  <b>Tu suscripción de Claude</b> (opcional, plan de pago): activa las funciones de IA, como estrategias de paneles, ideas de vídeo y resúmenes de comentarios.
                </span>
              </li>
            </ul>
            <p className="text-muted-foreground">Las claves se guardan solo en este ordenador.</p>
            <div className="flex justify-end">
              <Button onClick={() => setStep(1)}>
                Empezar <ArrowRight className="size-4" />
              </Button>
            </div>
          </Panel>
        )}

        {step === 1 && <YoutubeStep done={!!s?.hasYoutubeKey} onSaved={load} onNext={() => setStep(2)} onBack={() => setStep(0)} />}
        {step === 2 && <ClaudeStep s={s} onNext={() => setStep(3)} onBack={() => setStep(1)} />}

        {step === 3 && (
          <Panel icon={<CheckCircle2 className="size-6 text-good" />} title="Todo listo">
            <ul className="space-y-1.5">
              <li>{s?.hasYoutubeKey ? '✅' : '⚠️'} YouTube: {s?.hasYoutubeKey ? 'conectado' : 'sin clave (la app no podrá buscar)'}</li>
              <li>{s?.claudeSession ? '✅' : '➖'} IA con Claude: {s?.claudeSession ? 'activada' : 'sin configurar (puedes hacerlo luego en Ajustes)'}</li>
            </ul>
            <p className="text-muted-foreground">
              Puedes volver a este tutorial cuando quieras desde <b>Ajustes</b>.
            </p>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(2)}>
                Atrás
              </Button>
              <Button onClick={finish}>
                Abrir NicheStats <ArrowRight className="size-4" />
              </Button>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

function YoutubeStep({ done, onSaved, onNext, onBack }: { done: boolean; onSaved: () => void; onNext: () => void; onBack: () => void }) {
  return (
    <Panel icon={<Youtube className="size-6 text-bad" />} title="Clave de YouTube Data API">
      <p>Se crea gratis en Google Cloud con tu cuenta de Google. No hace falta tarjeta.</p>
      <ol className="space-y-3">
        <Step n={1}>
          Entra en <Link href="https://console.cloud.google.com/">Google Cloud Console</Link> con tu cuenta de Google. Si es la primera vez, acepta las condiciones.
        </Step>
        <Step n={2}>
          Arriba a la izquierda, abre el selector de proyectos → <b>Proyecto nuevo</b>. Llámalo, por ejemplo, «NicheStats» y pulsa <b>Crear</b>. Comprueba que queda seleccionado.
        </Step>
        <Step n={3}>
          Abre <Link href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">YouTube Data API v3</Link> y pulsa <b>Habilitar</b>.
        </Step>
        <Step n={4}>
          Ve a <Link href="https://console.cloud.google.com/apis/credentials">Credenciales</Link> → <b>Crear credenciales</b> → <b>Clave de API</b>. Copia la clave que aparece (empieza por <code>AIza</code>).
        </Step>
        <Step n={5}>
          Recomendado: pulsa <b>Editar clave</b> y, en «Restricciones de API», elige <b>Restringir clave</b> → <b>YouTube Data API v3</b> → Guardar. Deja «Restricciones de aplicación» en <b>Ninguna</b>.
        </Step>
        <Step n={6}>Pégala aquí. La app la comprueba con una consulta que gasta 1 unidad.</Step>
      </ol>
      <KeyForm
        saved={done}
        placeholder="AIza…"
        savedText="Clave de YouTube conectada."
        changeLabel="Cambiar clave"
        submit={async (key) => {
          const r = await api<{ warning?: string }>('/api/setup/youtube', { body: { key }, silent: true });
          onSaved();
          return r.warning;
        }}
        onNext={onNext}
        onBack={onBack}
        skipLabel="Saltar por ahora"
      />
    </Panel>
  );
}

/**
 * Campo de clave con «Comprobar y guardar». Si la clave es válida, el campo se bloquea con un aviso en verde
 * y se pasa solo al siguiente paso; si no, el error se queda debajo del campo.
 */
function KeyForm({
  saved,
  placeholder,
  savedText,
  changeLabel,
  submit,
  onNext,
  onBack,
  skipLabel,
}: {
  saved: boolean;
  placeholder: string;
  savedText: string;
  changeLabel: string;
  /** Guarda la clave; puede devolver un aviso (guardada, pero con algo que contar). Lanza si no es válida. */
  submit: (value: string) => Promise<string | undefined | void>;
  onNext: () => void;
  onBack: () => void;
  skipLabel: string;
  /** Si hay texto, no se puede guardar todavía y se explica por qué. */
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [editing, setEditing] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const locked = (saved || justSaved) && !editing;

  // Recién guardada: se deja ver el aviso un momento y se pasa al siguiente paso
  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(onNext, warning ? 4000 : 1500);
    return () => clearTimeout(t);
  }, [justSaved, warning]);

  async function save() {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError('');
    setWarning('');
    try {
      const w = await submit(value);
      setValue('');
      setWarning(w || '');
      setEditing(false);
      setJustSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido guardar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {locked ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 rounded-lg border border-[#199e70]/40 bg-[#199e70]/10 px-3 py-2.5 text-good">
            <CheckCircle2 className="size-4 shrink-0" />
            <span className="flex-1">{savedText}</span>
            {!justSaved && (
              <Button size="xs" variant="ghost" className="text-muted-foreground" onClick={() => setEditing(true)}>
                {changeLabel}
              </Button>
            )}
          </div>
          {warning && <p className="text-xs text-warn">{warning}</p>}
          {justSaved && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> Pasando al siguiente paso…
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              type="password"
              placeholder={placeholder}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError('');
              }}
              autoComplete="off"
              disabled={busy}
              aria-invalid={!!error}
              onKeyDown={(e) => e.key === 'Enter' && save()}
            />
            <Button onClick={save} disabled={!value.trim() || busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} {busy ? 'Comprobando…' : 'Comprobar y guardar'}
            </Button>
          </div>
          {error && <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">No se ha guardado: {error}</p>}
          {editing && (
            <button className="text-xs text-muted-foreground hover:underline" onClick={() => setEditing(false)}>
              Mantener la clave actual
            </button>
          )}
        </div>
      )}
      <Nav onBack={onBack} onNext={onNext} nextLabel={saved || justSaved ? 'Siguiente' : skipLabel} primary={locked} />
    </>
  );
}

function ClaudeStep({ s, onNext, onBack }: { s: Status | null; onNext: () => void; onBack: () => void }) {
  const bin = s?.claudeBin;
  const cmd = !bin ? 'claude auth login' : bin.endsWith('/.local/bin/claude') ? '~/.local/bin/claude auth login' : `"${bin}" auth login`;
  return (
    <Panel icon={<Sparkles className="size-6 text-[#d97757]" />} title="IA con tu suscripción de Claude (opcional)">
      <p>
        Las funciones de IA usan <b>Claude Code</b>, el programa oficial de Anthropic, con tu plan de Claude de pago (Pro, Max, Ultra, Team o Enterprise). No hace falta clave de API: gasta del uso de tu plan. Si no tienes plan, sáltate este paso: el resto de la app funciona igual.
      </p>
      <ol className="space-y-3">
        <Step n={1}>
          Abre la app <b>Terminal</b> (en Mac, búscala con ⌘ + espacio).
        </Step>
        <Step n={2}>
          {s?.claude ? (
            <Ok>Claude Code ya está instalado en este ordenador.</Ok>
          ) : (
            <>
              Instala Claude Code pegando esto en la Terminal y pulsando Intro:
              <Cmd text="curl -fsSL https://claude.ai/install.sh | bash" />
              <span className="text-xs text-muted-foreground">Esta pantalla lo detecta sola cuando termine la instalación.</span>
            </>
          )}
        </Step>
        <Step n={3}>
          {s?.claudeSession ? (
            <Ok>Sesión iniciada: las funciones de IA están activadas.</Ok>
          ) : (
            <>
              Inicia sesión con este comando. Se abre el navegador: entra con la cuenta de Claude de tu plan y autoriza.
              <Cmd text={cmd} />
              <span className="text-xs text-muted-foreground">Esta pantalla lo detecta sola en unos segundos. Si la Terminal dice «command not found», ciérrala, ábrela de nuevo y repite el comando.</span>
            </>
          )}
        </Step>
      </ol>
      <p className="text-xs text-muted-foreground">No hay que copiar ninguna clave: la app usa la sesión de Claude Code y no ve ni guarda tus credenciales.</p>
      <Nav onBack={onBack} onNext={onNext} nextLabel={s?.claudeSession ? 'Siguiente' : 'Saltar: usar sin IA'} primary={s?.claudeSession} />
    </Panel>
  );
}

function Panel({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="space-y-4 rounded-2xl border bg-card p-6 text-sm leading-relaxed">
      <div className="flex items-center gap-3">
        {icon}
        <h1 className="text-xl font-semibold">{title}</h1>
      </div>
      {children}
    </div>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{n}</span>
      <div className="min-w-0 flex-1 space-y-2 pt-0.5">{children}</div>
    </li>
  );
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-[#3987e5] hover:underline">
      {children}
      <ExternalLink className="size-3" />
    </a>
  );
}

function Cmd({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 font-mono text-xs">
      <Terminal className="size-3.5 shrink-0 text-muted-foreground" />
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap">{text}</code>
      <Button
        size="xs"
        variant="ghost"
        onClick={() => navigator.clipboard.writeText(text).then(() => toast.success('Copiado: pégalo en la Terminal'))}
      >
        <Copy className="size-3" /> Copiar
      </Button>
    </div>
  );
}

function Ok({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-[#199e70]/40 bg-[#199e70]/10 px-3 py-2 text-good">
      <CheckCircle2 className="size-4" /> {children}
    </div>
  );
}

function Nav({ onBack, onNext, nextLabel, primary }: { onBack: () => void; onNext: () => void; nextLabel: string; primary?: boolean }) {
  return (
    <div className="flex justify-between pt-1">
      <Button variant="ghost" onClick={onBack}>
        Atrás
      </Button>
      <Button variant={primary ? 'default' : 'secondary'} onClick={onNext}>
        {nextLabel} <ArrowRight className="size-4" />
      </Button>
    </div>
  );
}
