import { serve } from '@hono/node-server';
import { resolve } from 'node:path';
import { createApp } from './application/http/app';
import { createSettingsManager } from './domain/services/settings-manager';
import { createSqliteSettingsRepository } from './infrastructure/repositories/sqlite-settings-repository';
import { openDatabase } from './infrastructure/shared/database';
// A2 imports
import type { PositionsRouterDeps } from './application/http/positions';
import { createEvaluationFinder } from './domain/services/evaluation-finder';
import { createEvaluationRecorder } from './domain/services/evaluation-recorder';
import { createModelGameFinder } from './domain/services/model-game-finder';
import { createPlanFinder } from './domain/services/plan-finder';
import { createPositionReporter } from './domain/services/position-reporter';
import { createCloudEvalEvaluator } from './infrastructure/repositories/cloud-eval-evaluator';
import { createLichessExplorerClient } from './infrastructure/repositories/lichess-explorer-client';
import { createSqliteNoteRepository } from './infrastructure/repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from './infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from './infrastructure/repositories/sqlite-repertoire-repository';
import { loadTsvOpeningBook } from './infrastructure/repositories/tsv-opening-book';
import { createUciLocalEngine } from './infrastructure/repositories/uci-local-engine';
import { createRateLimiter } from './infrastructure/shared/rate-limiter';

/** Lichess explorer / cloud eval: one request in flight, at least this far apart. */
const LICHESS_SPACING_MS = 300;
// A2 imports end

const port = Number(process.env.PORT ?? 4317);
const databasePath = process.env.DATABASE_PATH ?? resolve(import.meta.dirname, '../../../data/chessbook.sqlite');

const db = await openDatabase(databasePath);

// --- repositories -----------------------------------------------------------------------------------------------
const settingsRepository = createSqliteSettingsRepository(db);

// --- infrastructure clients (A2, A6) ----------------------------------------------------------------------------
// A2: explorer + evaluations + opening names
const explorerClient = createLichessExplorerClient({
  db,
  rateLimiter: createRateLimiter(LICHESS_SPACING_MS),
  token: process.env.LICHESS_TOKEN,
});
const evaluator = createCloudEvalEvaluator({
  db,
  rateLimiter: createRateLimiter(LICHESS_SPACING_MS),
  token: process.env.LICHESS_TOKEN,
  localEngine: process.env.STOCKFISH_PATH ? createUciLocalEngine(process.env.STOCKFISH_PATH) : undefined,
});
const openingBook = await loadTsvOpeningBook();
// A2 end

// --- domain services --------------------------------------------------------------------------------------------
const settings = createSettingsManager(settingsRepository);
await seedUsernames();
// A2: positions
const positions: PositionsRouterDeps = {
  reporter: createPositionReporter({
    repertoires: createSqliteRepertoireRepository(db),
    moves: createSqliteRepertoireMoveRepository(db),
    notes: createSqliteNoteRepository(db),
    settings: settingsRepository,
    explorer: explorerClient,
    evaluator,
    openings: openingBook,
  }),
  evaluations: createEvaluationFinder(evaluator),
  evaluationRecorder: createEvaluationRecorder(evaluator),
  plans: createPlanFinder({ explorer: explorerClient }),
  modelGames: createModelGameFinder(explorerClient),
};
// A2 end

// --- http -------------------------------------------------------------------------------------------------------
const app = createApp({
  settings,
  repertoires: {},
  positions,
  practice: {},
  imports: {},
  games: {},
});

serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => {
  console.log(`chessbook server on http://127.0.0.1:${port}`);
});

async function seedUsernames(): Promise<void> {
  const current = await settings.get();
  const chesscomUsername = current.chesscomUsername ?? process.env.CHESSCOM_USERNAME;
  const lichessUsername = current.lichessUsername ?? process.env.LICHESS_USERNAME;
  if (chesscomUsername !== current.chesscomUsername || lichessUsername !== current.lichessUsername) {
    await settings.update({ chesscomUsername, lichessUsername });
  }
}
