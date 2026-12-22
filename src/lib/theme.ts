// Apariencia: oscuro (por defecto), claro o la del sistema. Se guarda en Ajustes (`theme`) y el layout la aplica
// en el servidor; «sistema» se resuelve en el navegador con prefers-color-scheme (script en Layout.astro).
export type Theme = 'dark' | 'light' | 'system';
export const THEMES: Theme[] = ['dark', 'light', 'system'];
export const isTheme = (x: unknown): x is Theme => THEMES.includes(x as Theme);

/** Aplica el tema al momento, sin recargar la página. */
export function applyTheme(t: Theme) {
  const root = document.documentElement;
  root.dataset.theme = t;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
}
