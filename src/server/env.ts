// Configuración leída en tiempo de ejecución.
//
// Nunca uses `import.meta.env.X` para claves: Vite incrusta esos valores al compilar y la app
// empaquetada llevaría dentro las claves del .env de quien la compiló. Usa `env('X')`.
import fs from 'node:fs';
import path from 'node:path';

let loaded = false;

function load() {
  if (loaded) return;
  loaded = true;
  // La app de escritorio no usa .env: las claves se guardan en Ajustes (base de datos del usuario)
  if (isDesktop()) return;
  const file = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(file)) return;
  try {
    process.loadEnvFile(file); // no pisa variables que ya existan en el entorno
  } catch (e) {
    console.error('[env] No se pudo leer .env:', (e as Error).message);
  }
}

/** Valor de una variable de entorno (o de .env en modo web), sin espacios; undefined si está vacía. */
export function env(name: string): string | undefined {
  load();
  return process.env[name]?.trim() || undefined;
}

/** true dentro de la app de escritorio (Electron). */
export function isDesktop() {
  return process.env.NF_DESKTOP === '1';
}

/** Carpeta de datos: `data/` del proyecto o, en la app de escritorio, la carpeta de la app en el Mac del usuario. */
export function dataDir(...parts: string[]) {
  return path.join(process.env.NF_DATA_DIR || path.resolve(process.cwd(), 'data'), ...parts);
}
