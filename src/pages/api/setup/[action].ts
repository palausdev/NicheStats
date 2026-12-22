import type { APIRoute } from 'astro';
import { getSetting, setSetting } from '@/server/store';
import { saveYoutubeKey } from '@/server/setup';
import { body, fail, json } from '@/server/services';

// Estado del tour guiado (ajuste «tour»): sin valor (nunca se ha ofrecido), 'pending' (toca enseñarlo) o 'done'.
// Solo se marca 'pending' al terminar el onboarding de una instalación nueva, o al pedirlo desde Ajustes:
// así no vuelve a salir al actualizar la app ni a quien ya la usaba antes de que existiera.

// GET /api/setup/tour → { pending }
export const GET: APIRoute = async ({ params }) => {
  try {
    if (params.action !== 'tour') return json({ error: 'Acción desconocida' }, 404);
    return json({ pending: (await getSetting<string | null>('tour', null)) === 'pending' });
  } catch (e) {
    return fail(e);
  }
};

// POST /api/setup/youtube {key} · /api/setup/done · /api/setup/tour-start · /api/setup/tour-done
export const POST: APIRoute = async ({ params, request }) => {
  try {
    const b = await body<{ key?: string }>(request);
    switch (params.action) {
      case 'youtube':
        return json(await saveYoutubeKey(b.key ?? ''));
      case 'done':
        await setSetting('onboardingDone', true);
        if ((await getSetting<string | null>('tour', null)) !== 'done') await setSetting('tour', 'pending');
        return json({ ok: true });
      case 'tour-start':
        await setSetting('tour', 'pending');
        return json({ ok: true });
      case 'tour-done':
        await setSetting('tour', 'done');
        return json({ ok: true });
      default:
        return json({ error: 'Acción desconocida' }, 404);
    }
  } catch (e) {
    return fail(e);
  }
};
