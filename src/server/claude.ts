// IA local usando el CLI de Claude Code en modo headless, con la sesión que el usuario haya iniciado en él.
// La app nunca pide, lee ni guarda credenciales de Claude: de la sesión se encarga Claude Code.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { env as envVar } from './env';

let cachedBin: string | null | undefined;

export function findClaudeBin(): string | null {
  // Solo se recuerda si se encontró: así detecta el CLI recién instalado sin reiniciar la app
  if (cachedBin) return cachedBin;
  const fromEnv = envVar('CLAUDE_BIN');
  const candidates: string[] = [];
  if (fromEnv) candidates.push(fromEnv);
  for (const dir of (process.env.PATH ?? '').split(':')) candidates.push(path.join(dir, 'claude'));
  const home = os.homedir();
  candidates.push(path.join(home, '.local/bin/claude'), path.join(home, '.claude/local/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude');
  // CLI que trae la app de escritorio de Claude
  const appDir = path.join(home, 'Library/Application Support/Claude/claude-code');
  try {
    const versions = fs.readdirSync(appDir).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions)
      for (const h of fs.readdirSync(path.join(appDir, v)))
        candidates.push(path.join(appDir, v, h, 'claude.app/Contents/MacOS/claude'));
  } catch {}
  cachedBin = candidates.find((c) => {
    try {
      fs.accessSync(c, fs.constants.X_OK);
      return fs.statSync(c).isFile();
    } catch {
      return false;
    }
  }) ?? null;
  return cachedBin;
}

export interface AskOpts {
  system?: string;
  model?: string;
  timeoutMs?: number;
  /** Herramientas de solo lectura permitidas (p. ej. ['Read'] para que mire imágenes de `cwd`). */
  tools?: string[];
  cwd?: string;
}

/** Entorno sin variables de otra sesión de Claude Code (ANTHROPIC_BASE_URL, CLAUDE_CODE_*…) ni claves de API: solo cuenta la sesión del CLI. */
function cleanEnv() {
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(ANTHROPIC_|CLAUDE_CODE_|CLAUDECODE|CLAUDE_AGENT_SDK|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_PREVIEW)/.test(k)) continue;
    env[k] = v;
  }
  return env;
}

export async function askClaude(prompt: string, opts: AskOpts = {}): Promise<{ text: string; model: string }> {
  const bin = findClaudeBin();
  if (!bin) throw new Error('No encuentro Claude Code en este ordenador. Instálalo desde Ajustes → «Tutorial de configuración» (o con `curl -fsSL https://claude.ai/install.sh | bash`).');
  const tools = opts.tools ?? [];
  const args = ['-p', '--output-format', 'json', '--tools', tools.join(','), '--no-session-persistence', '--strict-mcp-config'];
  if (tools.length) args.push('--allowedTools', ...tools);
  if (opts.model) args.push('--model', opts.model);
  if (opts.system) args.push('--system-prompt', opts.system);

  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: opts.cwd ?? os.tmpdir(), env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('Claude tardó demasiado en responder.'));
    }, opts.timeoutMs ?? 240_000);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      try {
        const j = JSON.parse(out.trim().split('\n').pop() ?? '{}');
        if (j.is_error || j.subtype?.startsWith('error')) return reject(new Error(friendly(String(j.result ?? j.error ?? 'Error de Claude'))));
        const model = Object.keys(j.modelUsage ?? {})[0] ?? opts.model ?? 'claude';
        resolve({ text: String(j.result ?? ''), model });
      } catch {
        reject(new Error(friendly((err || out || `Claude salió con código ${code}`).slice(0, 600))));
      }
    });
    child.stdin.end(prompt);
  });
}

function friendly(msg: string) {
  if (/token is invalid|401|not logged in|\/login|authenticat/i.test(msg)) {
    session = undefined;
    return 'Claude Code no tiene la sesión iniciada o ha caducado. Ejecuta `claude auth login` en una terminal y vuelve a intentarlo.';
  }
  return msg;
}

let session: { at: number; ok: boolean } | undefined;

/** ¿Hay sesión iniciada en Claude Code? Se lo pregunta al propio CLI (`claude auth status`), sin tocar sus credenciales. */
export async function claudeLoggedIn(): Promise<boolean> {
  const bin = findClaudeBin();
  if (!bin) return false;
  // Se recuerda un minuto; si no la había, solo 3 s, para detectarla nada más entrar
  if (session && Date.now() - session.at < (session.ok ? 60_000 : 3_000)) return session.ok;
  const ok = await new Promise<boolean>((resolve) => {
    execFile(bin, ['auth', 'status', '--json'], { cwd: os.tmpdir(), env: cleanEnv() as NodeJS.ProcessEnv, timeout: 10_000 }, (_err, stdout) => {
      try {
        resolve(JSON.parse(stdout).loggedIn === true);
      } catch {
        resolve(false);
      }
    });
  });
  session = { at: Date.now(), ok };
  return ok;
}

/** Extrae el primer objeto JSON de una respuesta (tolera texto o ```json alrededor). */
export function parseJsonReply<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Claude no devolvió JSON');
  return JSON.parse(body.slice(start, end + 1)) as T;
}
