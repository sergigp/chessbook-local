import { validator } from './validator';
import { matchError } from 'better-result';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { GameSourceName } from '@chessbook/domain/games/game-source';
import type { PlayerRatingsResponse } from '@chessbook/domain/games/player-ratings-response';
import type { PlayerRatings } from '../../infrastructure/client/game-source';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { NoUsernameConfigured, PlayerNotFound } from '../../domain/games/errors';
import type { RepertoireNotFound } from '../../domain/repertoire/errors';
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
      if (result.isErr()) return syncFailure(c, result.error);
      return c.json(result.value, 200);
    })
    .get('/review', validator('query', ReviewQuery), async (c) =>
      c.json(await deps.reviewer.list(c.req.valid('query').kind), 200),
    )
    .get('/performance', async (c) => c.json(await deps.performance.report(), 200))
    .get('/ratings', validator('query', RatingsQuery), async (c) => {
      const result = await deps.ratings.detect(c.req.valid('query').source);
      if (result.isErr()) return ratingsFailure(c, result.error);
      return c.json(toPlayerRatingsResponse(result.value), 200);
    })
    .post('/import-repertoire', validator('json', ImportRepertoireRequest), async (c) => {
      const result = await deps.importer.import(c.req.valid('json'));
      if (result.isErr()) return importFailure(c, result.error);
      return c.json(result.value, 200);
    });
}

function toPlayerRatingsResponse({ bullet, blitz, rapid, classical }: PlayerRatings): PlayerRatingsResponse {
  return { bullet, blitz, rapid, classical };
}

function syncFailure(c: Context, error: NoUsernameConfigured) {
  return matchError(error, { NoUsernameConfigured: ({ message }) => c.json({ error: message }, 422) });
}

function ratingsFailure(c: Context, error: NoUsernameConfigured | PlayerNotFound) {
  return matchError(error, {
    NoUsernameConfigured: ({ message }) => c.json({ error: message }, 422),
    PlayerNotFound: ({ message }) => c.json({ error: message }, 404),
  });
}

function importFailure(c: Context, error: RepertoireNotFound) {
  return matchError(error, { RepertoireNotFound: ({ message }) => c.json({ error: message }, 404) });
}
