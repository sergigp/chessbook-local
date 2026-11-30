import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { GameSourceName } from '@chessbook/domain/games/game-source';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { GamePerformanceReporter } from '../../domain/services/game-performance-reporter';
import type { GameRatingsDetector } from '../../domain/services/game-ratings-detector';
import type { GameRepertoireImporter } from '../../domain/services/game-repertoire-importer';
import type { GameReviewer } from '../../domain/services/game-reviewer';
import type { GameSynchronizer } from '../../domain/services/game-synchronizer';

export interface GamesRouterDeps {
  readonly synchronizer: GameSynchronizer;
  readonly reviewer: GameReviewer;
  readonly performance: GamePerformanceReporter;
  readonly ratings: GameRatingsDetector;
  readonly importer: GameRepertoireImporter;
}

const ReviewQuery = z.object({ kind: z.enum(['mistake', 'gap']).optional() });

const RatingsQuery = z.object({ source: GameSourceName });

const ImportRepertoireRequest = z.object({
  repertoireId: RepertoireId,
  source: z.enum(['chesscom', 'lichess', 'all']).default('all'),
  minGames: z.number().int().min(1).max(1000).default(3),
});

export function gamesRouter(deps: GamesRouterDeps) {
  return new Hono()
    .post('/sync', async (c) => {
      const result = await deps.synchronizer.sync();
      if (result.isErr()) return c.json({ error: result.error.message }, 422);
      return c.json(result.value, 200);
    })
    .get('/review', zValidator('query', ReviewQuery), async (c) =>
      c.json(await deps.reviewer.list(c.req.valid('query').kind), 200),
    )
    .get('/performance', async (c) => c.json(await deps.performance.report(), 200))
    .get('/ratings', zValidator('query', RatingsQuery), async (c) => {
      const result = await deps.ratings.detect(c.req.valid('query').source);
      if (result.isOk()) return c.json(result.value, 200);
      const error = result.error;
      switch (error._tag) {
        case 'NoUsernameConfigured':
          return c.json({ error: error.message }, 422);
        case 'PlayerNotFound':
          return c.json({ error: error.message }, 404);
        default: {
          const never: never = error;
          return never;
        }
      }
    })
    .post('/import-repertoire', zValidator('json', ImportRepertoireRequest), async (c) => {
      const result = await deps.importer.import(c.req.valid('json'));
      if (result.isErr()) return c.json({ error: result.error.message }, 404);
      return c.json(result.value, 200);
    });
}
