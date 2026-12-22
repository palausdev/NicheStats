// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import node from '@astrojs/node';

// Compilación para la app de escritorio (scripts/desktop-build.mjs): el servidor va empaquetado en un
// solo bundle minificado, sin node_modules salvo PGlite y pg.
const desktop = process.env.NF_DESKTOP_BUILD === '1';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // PGlite (Postgres en WASM) y pg se cargan tal cual desde node_modules
    ssr: { external: ['@electric-sql/pglite', 'pg'], ...(desktop ? { noExternal: true } : {}) },
    optimizeDeps: { exclude: ['@electric-sql/pglite'] },
    ...(desktop ? { build: { minify: true, sourcemap: false } } : {}),
  },
  adapter: node({ mode: 'standalone' }),
  server: { port: 4321 },
  devToolbar: { enabled: false },
});
