// Configuración inicial (onboarding de la app de escritorio) y aviso de versiones nuevas.
import { addQuota, setSetting } from './store';

/** Comprueba una clave de YouTube con una llamada de 1 unidad y, si funciona, la guarda. */
export async function saveYoutubeKey(raw: string): Promise<{ ok: true; warning?: string }> {
  const key = raw.replace(/\s+/g, '');
  if (!key) throw new Error('Pega la clave de YouTube.');
  // Canal de Google for Developers: siempre existe
  const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=id&id=UC_x5XG1OV2P6uZZ5FSM9Ttw&key=${encodeURIComponent(key)}`);
  await addQuota(1);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const reason: string = body?.error?.errors?.[0]?.reason ?? body?.error?.details?.[0]?.reason ?? body?.error?.status ?? '';
    const message: string = body?.error?.message ?? '';
    if (reason === 'quotaExceeded') {
      await setSetting('youtubeApiKey', key);
      return { ok: true, warning: 'La clave funciona, pero hoy ya no le queda cuota. Se reinicia a medianoche (hora del Pacífico).' };
    }
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason + message))
      throw new Error('La clave es correcta, pero la YouTube Data API v3 no está activada en ese proyecto (paso 3). Si acabas de activarla, espera un minuto y vuelve a probar.');
    if (/referer|REFERRER|ipRefererBlocked/i.test(reason + message))
      throw new Error('La clave tiene una restricción de sitios web. En Credenciales, deja «Restricciones de aplicación» en «Ninguna» (la de API puede quedarse en YouTube Data API v3).');
    if (/keyInvalid|API_KEY_INVALID|keyExpired|API key/i.test(reason + message))
      throw new Error('La clave no es válida. Revisa que la copiaste entera (empieza por «AIza»).');
    throw new Error(`YouTube ha rechazado la clave: ${message.replace(/<[^>]+>/g, '') || res.status}`);
  }
  await setSetting('youtubeApiKey', key);
  return { ok: true };
}

// ---------- Versiones nuevas (solo si la app de escritorio define NF_UPDATE_REPO)
export interface UpdateInfo {
  current: string | null;
  latest: string | null;
  newer: boolean;
  url: string | null;
  notes: string | null;
}

const g = globalThis as unknown as { __nfUpdate?: { at: number; info: UpdateInfo } };
const parse = (v: string) => v.replace(/^v/, '').split(/[.-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
export function isNewer(latest: string, current: string) {
  const a = parse(latest);
  const b = parse(current);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export async function checkUpdate(force = false): Promise<UpdateInfo> {
  const current = process.env.NF_APP_VERSION ?? null;
  const repo = process.env.NF_UPDATE_REPO;
  const none: UpdateInfo = { current, latest: null, newer: false, url: null, notes: null };
  if (!current || !repo) return none;
  if (!force && g.__nfUpdate && Date.now() - g.__nfUpdate.at < 6 * 3600_000) return g.__nfUpdate.info;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'NicheStats' } });
    if (!res.ok) return none; // sin publicaciones todavía o sin conexión: no se avisa
    const r = await res.json();
    const latest = String(r.tag_name ?? '').replace(/^v/, '');
    const info: UpdateInfo = { current, latest: latest || null, newer: !!latest && isNewer(latest, current), url: r.html_url ?? null, notes: r.body ? String(r.body).slice(0, 2000) : null };
    g.__nfUpdate = { at: Date.now(), info };
    return info;
  } catch {
    return none;
  }
}
