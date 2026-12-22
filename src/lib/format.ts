const full = new Intl.NumberFormat('es');
const dec = (n: number) => new Intl.NumberFormat('es', { maximumFractionDigits: n >= 100 ? 0 : 1 }).format(n);

/** 1,2K · 45,3M · 4,8B (sufijos habituales en YouTube) */
export function num(n?: number | null): string {
  if (n == null || isNaN(n)) return '—';
  const a = Math.abs(n);
  if (a >= 1e9) return dec(n / 1e9) + 'B';
  if (a >= 1e6) return dec(n / 1e6) + 'M';
  if (a >= 1e3) return dec(n / 1e3) + 'K';
  return dec(n);
}
export const numFull = (n?: number | null) => (n == null || isNaN(n) ? '—' : full.format(Math.round(n)));
export const pct = (n?: number | null, d = 0) => (n == null || isNaN(n) ? '—' : `${(n * 100).toFixed(d)}%`);
export const mult = (n?: number | null) => (n == null || isNaN(n) ? '—' : `×${n >= 10 ? n.toFixed(0) : n.toFixed(1)}`);
export const money = (n?: number | null) => (n == null || isNaN(n) ? '—' : '$' + num(n));

export function duration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export function ago(input: string | number) {
  const days = typeof input === 'number' ? input : (Date.now() - new Date(input).getTime()) / 86400_000;
  if (days < 1) return 'hoy';
  if (days < 2) return 'ayer';
  if (days < 30) return `hace ${Math.floor(days)} d`;
  if (days < 365) return `hace ${Math.floor(days / 30)} m`;
  const y = days / 365;
  return `hace ${y < 10 ? y.toFixed(1).replace('.0', '') : Math.floor(y)} a`;
}

export const date = (iso: string) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

export function scoreTone(score: number) {
  if (score >= 5) return 'bg-[#d95926]/20 text-hot ring-[#d95926]/40';
  if (score >= 2) return 'bg-[#c98500]/15 text-warn ring-[#c98500]/35';
  if (score >= 1) return 'bg-[#199e70]/15 text-good ring-[#199e70]/30';
  return 'bg-muted text-muted-foreground ring-border';
}

export const ytVideo = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const ytChannel = (id: string) => `https://www.youtube.com/channel/${id}`;
