import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { SettingsManager } from '../../domain/services/settings-manager';
import { gamesRouter, type GamesRouterDeps } from './games';
import { importsRouter, type ImportsRouterDeps } from './imports';
import { positionsRouter, type PositionsRouterDeps } from './positions';
import { practiceRouter, type PracticeRouterDeps } from './practice';
import { repertoiresRouter, type RepertoiresRouterDeps } from './repertoires';
import { settingsRouter } from './settings';

export interface AppDeps {
  readonly settings: SettingsManager;
  readonly repertoires: RepertoiresRouterDeps;
  readonly positions: PositionsRouterDeps;
  readonly practice: PracticeRouterDeps;
  readonly imports: ImportsRouterDeps;
  readonly games: GamesRouterDeps;
}

export function createApp(deps: AppDeps) {
  const app = new Hono()
    .basePath('/api')
    .route('/settings', settingsRouter(deps.settings))
    .route('/repertoires', repertoiresRouter(deps.repertoires))
    .route('/repertoires', importsRouter(deps.imports))
    .route('/positions', positionsRouter(deps.positions))
    .route('/practice', practiceRouter(deps.practice))
    .route('/games', gamesRouter(deps.games));
  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: error.message }, 500);
  });
  return app;
}

export type AppType = ReturnType<typeof createApp>;
