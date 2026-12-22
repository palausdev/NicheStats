// NicheStats Open para macOS (Electron).
//
// Arranca el servidor de la app (el mismo de `npm run build`) en un proceso aparte, espera a que
// responda y lo muestra en una ventana. Los datos viven en ~/Library/Application Support/NicheStats Open.
const { app, BrowserWindow, dialog, shell, utilityProcess } = require('electron');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

// «usuario/repositorio» de GitHub donde publicas tus versiones, para que la app avise de las nuevas.
// Vacío = no se busca ninguna.
const UPDATE_REPO = '';
const PREFERRED_PORT = 47331; // fijo para que el navegador interno conserve lo guardado entre aperturas

// Este archivo se ejecuta desde la carpeta que prepara scripts/desktop-build.mjs (desktop/app o el .app):
// a su lado están dist/ (servidor y web compilados) y migrations/
const ROOT = __dirname;

const SERVER_ENTRY = path.join(ROOT, 'dist/server/entry.mjs');
const MIGRATIONS = path.join(ROOT, 'migrations');
const DATA_DIR = path.join(app.getPath('userData'), 'data');
const LOG_DIR = path.join(app.getPath('userData'), 'logs');

let server = null;
let win = null;
let quitting = false;
let baseUrl = '';

// Una sola instancia: la base de datos embebida no admite dos procesos a la vez
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    // Sin empaquetar (make desktop) el Dock mostraría el icono de Electron
    const icon = path.join(ROOT, 'icon.png');
    if (!app.isPackaged && app.dock && fs.existsSync(icon)) app.dock.setIcon(icon);
    start();
  });
}

function freePort(preferred) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => {
      const any = net.createServer();
      any.listen(0, '127.0.0.1', () => {
        const { port } = any.address();
        any.close(() => resolve(port));
      });
    });
    probe.listen(preferred, '127.0.0.1', () => probe.close(() => resolve(preferred)));
  });
}

async function waitForServer(url, ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (!server) throw new Error('El servidor se ha cerrado al arrancar.');
    try {
      const r = await fetch(`${url}/api/status`);
      if (r.ok) return r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('El servidor no ha respondido a tiempo.');
}

function startServer(port) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const log = fs.createWriteStream(path.join(LOG_DIR, 'server.log'), { flags: 'w' });
  const env = { ...process.env };
  // Nada de claves heredadas del entorno: la app usa las que guarda cada usuario en Ajustes
  for (const k of Object.keys(env)) if (/^(ANTHROPIC_|CLAUDE_CODE_|YOUTUBE_API_KEY|DATABASE_URL)/.test(k)) delete env[k];
  Object.assign(env, {
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    NF_DESKTOP: '1',
    NF_DATA_DIR: DATA_DIR,
    NF_MIGRATIONS_DIR: MIGRATIONS,
    NF_APP_VERSION: app.getVersion(),
    NF_UPDATE_REPO: UPDATE_REPO,
  });
  server = utilityProcess.fork(SERVER_ENTRY, [], { env, cwd: app.getPath('userData'), stdio: 'pipe', serviceName: 'NicheStats Open' });
  server.stdout?.pipe(log);
  server.stderr?.pipe(log);
  server.on('exit', (code) => {
    server = null;
    if (!quitting) {
      dialog.showErrorBox('NicheStats se ha detenido', `El servidor interno se ha cerrado (código ${code}).\n\nDetalles en:\n${path.join(LOG_DIR, 'server.log')}`);
      app.quit();
    }
  });
}

async function start() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'NicheStats Open',
    // Sin la barra de título gris: los botones de la ventana quedan sobre la barra lateral (ver global.css)
    titleBarStyle: 'hidden',
    trafficLightPosition: { x: 18, y: 14 },
    backgroundColor: '#0a0a0a',
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'loading.html'));

  // Enlaces externos (YouTube, Google Cloud, Claude…) en el navegador del usuario
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url) && !url.startsWith(baseUrl)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (baseUrl && !url.startsWith(baseUrl) && /^https?:/.test(url)) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });
  win.on('closed', () => (win = null));

  try {
    const port = await freePort(PREFERRED_PORT);
    baseUrl = `http://127.0.0.1:${port}`;
    startServer(port);
    const status = await waitForServer(baseUrl, 90_000);
    await win?.loadURL(`${baseUrl}${status.onboardingDone ? '/' : '/bienvenida'}`);
  } catch (e) {
    dialog.showErrorBox('No se pudo abrir NicheStats', `${e.message}\n\nDetalles en:\n${path.join(LOG_DIR, 'server.log')}`);
    app.quit();
  }
}

app.on('window-all-closed', () => app.quit());

// Al salir se pide al servidor que cierre la base de datos antes de terminar
app.on('will-quit', (e) => {
  if (!server) return;
  e.preventDefault();
  quitting = true;
  const s = server;
  const done = () => {
    server = null;
    app.quit();
  };
  s.once('exit', done);
  s.kill();
  setTimeout(done, 4000);
});
