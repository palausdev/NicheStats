// Utilidades de texto seguras con Unicode.

/** Quita mitades de emoji sueltas (surrogates sin pareja), que Postgres no acepta dentro de JSON. */
export function wellFormed(s: string): string {
  return (s as any).toWellFormed ? (s as any).toWellFormed() : s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�');
}

/** Recorta a `max` caracteres sin partir emojis ni otros caracteres compuestos. */
export function truncate(s: string, max: number): string {
  return Array.from(s).slice(0, max).join('');
}

/** Aplica wellFormed a todos los textos de un objeto (para guardarlo como jsonb). */
export function deepWellFormed<T>(v: T): T {
  if (typeof v === 'string') return wellFormed(v) as T;
  if (Array.isArray(v)) return v.map(deepWellFormed) as T;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = deepWellFormed(x);
    return out as T;
  }
  return v;
}
