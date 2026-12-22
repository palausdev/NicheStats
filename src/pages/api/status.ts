import type { APIRoute } from 'astro';
import { dbStats, getSetting, getYoutubeKey, quotaToday } from '@/server/store';
import { claudeLoggedIn, findClaudeBin } from '@/server/claude';
import { listBoards, listNicheSearches, recentChannels } from '@/server/repo';
import { dbKind } from '@/server/db';
import { ensureMonitor } from '@/server/sync';
import { fail, json, recentStats } from '@/server/services';
import { isDesktop } from '@/server/env';

export const GET: APIRoute = async () => {
  try {
    ensureMonitor();
    const key = await getYoutubeKey();
    const fromSettings = await getSetting<string | undefined>('youtubeApiKey', undefined);
    return json({
      desktop: isDesktop(),
      version: process.env.NF_APP_VERSION ?? null,
      onboardingDone: await getSetting<boolean>('onboardingDone', false),
      hasYoutubeKey: !!key,
      keySource: fromSettings ? 'ajustes' : key ? '.env' : null,
      claude: !!findClaudeBin(),
      claudeSession: await claudeLoggedIn(),
      claudeBin: findClaudeBin(),
      updates: !!process.env.NF_UPDATE_REPO,
      quota: { used: await quotaToday(), limit: 10000 },
      db: { kind: await dbKind(), ...(await dbStats()) },
      defaultRpm: await getSetting<number>('defaultRpm', 3),
      theme: await getSetting<string>('theme', 'dark'),
      recentChannels: await recentChannels(20),
      niches: await listNicheSearches({ saved: true, limit: 8 }),
      boards: (await listBoards()).map((b) => ({ id: b.id, name: b.name, updatedAt: b.updatedAt, channels: b.nodes.filter((n) => n.type === 'channel').length })),
      stats: await recentStats(),
    });
  } catch (e) {
    return fail(e);
  }
};
