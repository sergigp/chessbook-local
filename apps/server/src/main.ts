import { serve } from '@hono/node-server';
import { resolve } from 'node:path';
import { createApp } from './application/http/app';
import { createSettingsManager } from './domain/services/settings-manager';
import { createSqliteSettingsRepository } from './infrastructure/repositories/sqlite-settings-repository';
import { openDatabase } from './infrastructure/shared/database';
// --- A6 games imports ---
import { createGamePerformanceReporter } from './domain/services/game-performance-reporter';
import { createGameRatingsDetector } from './domain/services/game-ratings-detector';
import { createGameRepertoireImporter } from './domain/services/game-repertoire-importer';
import { createGameReviewer } from './domain/services/game-reviewer';
import { createGameSynchronizer } from './domain/services/game-synchronizer';
import { createChesscomGameSource } from './infrastructure/client/chesscom-game-source';
import { createLichessGameSource } from './infrastructure/client/lichess-game-source';
import type { ExplorerClient } from './infrastructure/repositories/lichess-explorer-client';
import { createSqliteGameRepository } from './infrastructure/repositories/sqlite-game-repository';
import { createSqliteRepertoireMoveRepository } from './infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from './infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteSrsCardRepository } from './infrastructure/repositories/sqlite-srs-card-repository';
import type { OpeningBook } from './infrastructure/repositories/tsv-opening-book';
import { systemClock } from './infrastructure/shared/clock';
import { randomIds } from './infrastructure/shared/id-generator';
// --- end A6 games imports ---

const port = Number(process.env.PORT ?? 4317);
const databasePath = process.env.DATABASE_PATH ?? resolve(import.meta.dirname, '../../../data/chessbook.sqlite');

const db = await openDatabase(databasePath);

// --- repositories -----------------------------------------------------------------------------------------------
const settingsRepository = createSqliteSettingsRepository(db);

// --- infrastructure clients (A2, A6) ----------------------------------------------------------------------------
// --- A6 games infrastructure ---
const gameRepository = createSqliteGameRepository(db);
const gameRepertoireRepository = createSqliteRepertoireRepository(db);
const gameRepertoireMoveRepository = createSqliteRepertoireMoveRepository(db);
const gameSrsCardRepository = createSqliteSrsCardRepository(db);
const gameSources = [createLichessGameSource({ token: process.env.LICHESS_TOKEN }), createChesscomGameSource()];
// TODO(C): replace with the A2 explorer client and opening book once merged (cache-only lookups → unknown for now).
const gamesExplorer: ExplorerClient = {
  lichess: async () => undefined,
  masters: async () => undefined,
  prefetch: () => {},
  pendingCount: () => 0,
};
const gamesOpeningBook: OpeningBook = { lookup: () => undefined, nameAlong: () => undefined };
// --- end A6 games infrastructure ---

// --- domain services --------------------------------------------------------------------------------------------
const settings = createSettingsManager(settingsRepository);
await seedUsernames();
// --- A6 games services ---
const gameReviewer = createGameReviewer({
  games: gameRepository,
  repertoires: gameRepertoireRepository,
  repertoireMoves: gameRepertoireMoveRepository,
  srsCards: gameSrsCardRepository,
  settings: settingsRepository,
  explorer: gamesExplorer,
  openingBook: gamesOpeningBook,
  clock: systemClock,
});
const games = {
  synchronizer: createGameSynchronizer({
    sources: gameSources,
    games: gameRepository,
    settings: settingsRepository,
    reviewer: gameReviewer,
  }),
  reviewer: gameReviewer,
  performance: createGamePerformanceReporter(gameRepository, gamesOpeningBook),
  ratings: createGameRatingsDetector(gameSources, settingsRepository),
  importer: createGameRepertoireImporter({
    games: gameRepository,
    repertoires: gameRepertoireRepository,
    repertoireMoves: gameRepertoireMoveRepository,
    clock: systemClock,
    ids: randomIds,
  }),
};
// --- end A6 games services ---

// --- http -------------------------------------------------------------------------------------------------------
const app = createApp({
  settings,
  repertoires: {},
  positions: {},
  practice: {},
  imports: {},
  games,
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
