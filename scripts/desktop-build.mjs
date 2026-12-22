// Compila NicheStats como app de escritorio (Electron).
//
//   node scripts/desktop-build.mjs          prepara desktop/app (servidor compilado + Electron)
//   node scripts/desktop-build.mjs --open   …y abre la app sin empaquetar, para probarla
//   node scripts/desktop-build.mjs --dist   …y genera los .dmg en release/ (Apple Silicon e Intel)
//
// La compilación se hace sin claves en el entorno y se comprueba que ninguna clave del .env acaba
// dentro del paquete: la app que se reparte nunca lleva las claves de quien la compila.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const stage = path.join(root, 'desktop/app');
const mode = process.argv[2];
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const SECRET_VARS = /^(ANTHROPIC_|CLAUDE_CODE_|YOUTUBE_API_KEY|DATABASE_URL)/;

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: root, ...opts });
  if (r.status !== 0) {
    console.error(`✖ Ha fallado: ${cmd} ${args.join(' ')}`);
    process.exit(r.status ?? 1);
  }
}
const installed = (name) => JSON.parse(fs.readFileSync(path.join(root, 'node_modules', name, 'package.json'), 'utf8')).version;

// 1. Servidor y web, sin claves en el entorno
console.log('— Compilando el servidor (modo escritorio)…');
const env = { ...process.env, NF_DESKTOP_BUILD: '1' };
for (const k of Object.keys(env)) if (SECRET_VARS.test(k)) delete env[k];
fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
run('npx', ['astro', 'build'], { env });

// 2. Ninguna clave del .env puede estar dentro de lo compilado
const secrets = [];
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
    if (m && m[2].replace(/^["']|["']$/g, '').length >= 12) secrets.push([m[1], m[2].replace(/^["']|["']$/g, '')]);
  }
}
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
for (const file of walk(path.join(root, 'dist'))) {
  const text = fs.readFileSync(file, 'latin1');
  for (const [name, value] of secrets)
    if (text.includes(value)) {
      console.error(`✖ La clave ${name} del .env aparece en ${path.relative(root, file)}. No se empaqueta.`);
      process.exit(1);
    }
}
console.log(`✔ Sin claves dentro del paquete (${secrets.length} valores del .env comprobados)`);

// 3. Carpeta de la app: servidor compilado, migraciones, Electron y solo PGlite y pg como dependencias
console.log('— Preparando desktop/app…');
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
fs.cpSync(path.join(root, 'dist'), path.join(stage, 'dist'), { recursive: true });
fs.cpSync(path.join(root, 'src/server/db/migrations'), path.join(stage, 'migrations'), { recursive: true });
for (const f of ['main.cjs', 'loading.html']) fs.copyFileSync(path.join(root, 'desktop', f), path.join(stage, f));
fs.copyFileSync(path.join(root, 'desktop/build/icon.png'), path.join(stage, 'icon.png')); // Dock al probar sin empaquetar
fs.writeFileSync(
  path.join(stage, 'package.json'),
  JSON.stringify(
    {
      name: 'nichestats-open',
      productName: 'NicheStats Open',
      version: pkg.version,
      description: pkg.description,
      author: 'palausdev',
      main: 'main.cjs',
      private: true,
      license: pkg.license,
      dependencies: { '@electric-sql/pglite': installed('@electric-sql/pglite'), pg: installed('pg') },
    },
    null,
    2,
  ),
);
run('npm', ['install', '--omit=dev', '--no-audit', '--no-fund', '--no-package-lock'], { cwd: stage });
console.log(`✔ App preparada en desktop/app (versión ${pkg.version})`);

if (mode === '--open') {
  run('npx', ['electron', stage]);
} else if (mode === '--dist') {
  console.log('— Generando los .dmg…');
  run('npx', ['electron-builder', '--mac', '--config', 'desktop/electron-builder.yml', `-c.electronVersion=${installed('electron')}`], {
    env: { ...env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' },
  });
  console.log('✔ Instaladores en release/');
}
