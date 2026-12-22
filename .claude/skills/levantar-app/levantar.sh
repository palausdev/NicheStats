#!/usr/bin/env bash
# Levanta NicheStats en local para probarlo.
#
#   levantar.sh            comprueba todo y arranca (o reutiliza) el servidor en segundo plano
#   levantar.sh --restart  lo para y lo vuelve a arrancar (tras cambiar .env, el esquema o astro.config)
#   levantar.sh --stop     lo para
#   levantar.sh --smoke    además prueba las rutas principales sin gastar cuota de YouTube
#
# Códigos de salida: 0 listo · 2 falta Node 22 · 3 falta .env o la clave · 4 el servidor no responde
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT"
PORT="${PORT:-4321}"
URL="http://localhost:$PORT"
export PATH="$HOME/.local/node/bin:$PATH"

RESTART=0
STOP=0
SMOKE=0
for a in "$@"; do
  case "$a" in
    --restart) RESTART=1 ;;
    --stop) STOP=1 ;;
    --smoke) SMOKE=1 ;;
    *) echo "Opción desconocida: $a"; exit 1 ;;
  esac
done

ok() { echo "✔ $*"; }
warn() { echo "• $*"; }
fail() { echo "✖ $*"; }

if [ "$STOP" = 1 ]; then
  npx astro dev stop 2>/dev/null | sed -E 's/.*"message":"([^"]*)".*/\1/'
  exit 0
fi

# ---------- 1. Node 22
if ! command -v node >/dev/null 2>&1; then
  fail "No hay Node.js. Instálalo con: make node"
  exit 2
fi
if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  fail "Node $(node -v) es antiguo; hace falta 22 o más. Ejecuta: make node"
  exit 2
fi
ok "Node $(node -v)"

# ---------- 2. Dependencias (si faltan o cambió package-lock.json)
# Si node_modules es un enlace (p. ej. un worktree que comparte las del checkout principal) no se toca:
# `npm ci` borraría el contenido del destino del enlace.
if [ -L node_modules ]; then
  ok "Dependencias enlazadas ($(readlink node_modules)); no se reinstalan"
elif [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  warn "Instalando dependencias (npm ci)…"
  npm ci --no-audit --no-fund >/dev/null 2>&1 || { fail "npm ci ha fallado: ejecútalo a mano para ver el error"; exit 1; }
fi
ok "Dependencias instaladas"

# ---------- 3. .env
if [ ! -f .env ]; then
  cp .env.example .env
  fail ".env no existía: lo he creado desde .env.example. Pon YOUTUBE_API_KEY y vuelve a lanzar."
  exit 3
fi
if grep -qE '^YOUTUBE_API_KEY=.+' .env; then ok "YOUTUBE_API_KEY en .env"; else
  # También vale si se guardó desde Ajustes en la app: lo confirmará /api/status
  warn "YOUTUBE_API_KEY vacía en .env (vale si la pusiste en Ajustes)"
fi

# ---------- 4. Servidor
running() { curl -sf -o /dev/null --max-time 5 "$URL/api/status"; }

if [ "$RESTART" = 1 ]; then
  npx astro dev stop >/dev/null 2>&1 || true
  sleep 1
fi

if running; then
  ok "El servidor ya estaba en marcha en $URL"
else
  # Sin variables de otra sesión de Claude Code (desviarían la autenticación del CLI)
  env -u ANTHROPIC_BASE_URL -u ANTHROPIC_API_KEY npx astro dev --background --port "$PORT" >/dev/null 2>&1 || true
  printf "… esperando a que responda"
  for _ in $(seq 1 60); do
    if running; then break; fi
    printf "."
    sleep 1
  done
  echo
  if ! running; then
    fail "El servidor no responde en $URL. Últimos logs:"
    npx astro dev logs 2>/dev/null | tail -15
    exit 4
  fi
  ok "Servidor arrancado en $URL"
fi

# ---------- 5. Resumen (de /api/status)
curl -s --max-time 15 "$URL/api/status" | node -e '
let s = "";
process.stdin.on("data", (d) => (s += d)).on("end", () => {
  try {
    const d = JSON.parse(s);
    if (d.error) return console.log("✖ /api/status: " + d.error);
    const k = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace(".", ",").replace(",0", "") + "K" : String(n));
    console.log((d.hasYoutubeKey ? "✔" : "✖") + " YouTube API: " + (d.hasYoutubeKey ? "conectada (" + d.keySource + ")" : "sin clave"));
    console.log((d.claude && d.claudeSession ? "✔" : "•") + " Claude: " + (!d.claude ? "CLI no encontrado" : d.claudeSession ? "sesión iniciada" : "sin sesión (make claude-login)"));
    console.log("✔ Base de datos: " + (d.db.kind === "pglite" ? "Postgres embebido (data/pg)" : "Postgres (DATABASE_URL)") + " · " + d.db.channels + " canales · " + d.db.videos + " vídeos");
    console.log("• Cuota de hoy: " + k(d.quota.used) + " / " + k(d.quota.limit));
    console.log("• Paneles: " + d.stats.boards + " · Nichos guardados: " + d.stats.niches);
  } catch {
    console.log("• No se pudo leer /api/status");
  }
});'

# ---------- 6. Prueba rápida (0 unidades: solo datos ya guardados)
if [ "$SMOKE" = 1 ]; then
  echo "— Prueba rápida de rutas (sin gastar cuota)"
  check() {
    local code
    code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 20 "$URL$1")
    if [ "$code" = 200 ]; then ok "$1"; else fail "$1 → HTTP $code"; fi
  }
  for p in / /niche /channel /boards /projects /settings /api/boards /api/projects /api/niches /api/discover /api/videos/new; do check "$p"; done
fi

echo ""
echo "Abre $URL"
