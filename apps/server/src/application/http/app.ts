import { Hono, type ErrorHandler } from 'hono';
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
  app.onError(errorHandler());
  return app;
}

/** Deliberate HTTP errors keep their message; anything else is logged and answered without its internal details. */
export function errorHandler(log: (error: unknown) => void = console.error): ErrorHandler {
  return (error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    log(error);
    return c.json({ error: 'Internal server error' }, 500);
  };
}

export type AppType = ReturnType<typeof createApp>;
