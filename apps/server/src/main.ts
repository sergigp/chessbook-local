import { serve } from '@hono/node-server';
import { resolve } from 'node:path';
import { createApp } from './application/http/app';
import { createSettingsManager } from './domain/services/settings-manager';
import { createSqliteSettingsRepository } from './infrastructure/repositories/sqlite-settings-repository';
import { openDatabase } from './infrastructure/shared/database';
// --- A3 repertoires: imports ---
import { createAutofiller } from './domain/services/autofiller';
import { createCoverageCalculator } from './domain/services/coverage-calculator';
import { createMoveEditor } from './domain/services/move-editor';
import { createRepertoireManager } from './domain/services/repertoire-manager';
import { createRepertoireOverviewer } from './domain/services/repertoire-overviewer';
import { createTreeBuilder } from './domain/services/tree-builder';
import { createTrimmer } from './domain/services/trimmer';
import type { Evaluator } from './infrastructure/repositories/cloud-eval-evaluator';
import type { ExplorerClient } from './infrastructure/repositories/lichess-explorer-client';
import { createSqliteCoverageCacheRepository } from './infrastructure/repositories/sqlite-coverage-cache-repository';
import { createSqliteNoteRepository } from './infrastructure/repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from './infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from './infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteSrsCardRepository } from './infrastructure/repositories/sqlite-srs-card-repository';
import type { OpeningBook } from './infrastructure/repositories/tsv-opening-book';
import { systemClock } from './infrastructure/shared/clock';
import { randomIds } from './infrastructure/shared/id-generator';
// --- end A3 repertoires: imports ---

const port = Number(process.env.PORT ?? 4317);
const databasePath = process.env.DATABASE_PATH ?? resolve(import.meta.dirname, '../../../data/chessbook.sqlite');

const db = await openDatabase(databasePath);

// --- repositories -----------------------------------------------------------------------------------------------
const settingsRepository = createSqliteSettingsRepository(db);
// --- A3 repertoires: repositories ---
const repertoireRepository = createSqliteRepertoireRepository(db);
const repertoireMoveRepository = createSqliteRepertoireMoveRepository(db);
const noteRepository = createSqliteNoteRepository(db);
const srsCardRepository = createSqliteSrsCardRepository(db);
const coverageCacheRepository = createSqliteCoverageCacheRepository(db);
// --- end A3 repertoires: repositories ---

// --- infrastructure clients (A2, A6) ----------------------------------------------------------------------------
// TODO(C): replace these offline placeholders with the A2 explorer client, evaluator and opening book.
const explorerClient: ExplorerClient = {
  lichess: async () => undefined,
  masters: async () => undefined,
  prefetch: () => undefined,
  pendingCount: () => 0,
};
const evaluator: Evaluator = { evaluate: async () => undefined, prefetch: () => undefined, pendingCount: () => 0 };
const openingBook: OpeningBook = { lookup: () => undefined, nameAlong: () => undefined };

// --- domain services --------------------------------------------------------------------------------------------
const settings = createSettingsManager(settingsRepository);
await seedUsernames();
// --- A3 repertoires: services ---
const repertoireManager = createRepertoireManager({
  repertoires: repertoireRepository,
  ids: randomIds,
  clock: systemClock,
});
await repertoireManager.ensureDefaults();
const coverageCalculator = createCoverageCalculator({
  repertoires: repertoireRepository,
  moves: repertoireMoveRepository,
  settings: settingsRepository,
  cache: coverageCacheRepository,
  explorer: explorerClient,
  openings: openingBook,
  clock: systemClock,
});
const repertoires = {
  manager: repertoireManager,
  coverage: coverageCalculator,
  overviewer: createRepertoireOverviewer({
    repertoires: repertoireRepository,
    cards: srsCardRepository,
    coverage: coverageCalculator,
    explorer: explorerClient,
    evaluator,
    clock: systemClock,
  }),
  moveEditor: createMoveEditor({
    repertoires: repertoireRepository,
    moves: repertoireMoveRepository,
    notes: noteRepository,
    ids: randomIds,
    clock: systemClock,
  }),
  autofiller: createAutofiller({
    repertoires: repertoireRepository,
    moves: repertoireMoveRepository,
    coverage: coverageCalculator,
    explorer: explorerClient,
    evaluator,
    ids: randomIds,
    clock: systemClock,
  }),
  trimmer: createTrimmer({
    repertoires: repertoireRepository,
    moves: repertoireMoveRepository,
    coverage: coverageCalculator,
  }),
  treeBuilder: createTreeBuilder({
    repertoires: repertoireRepository,
    cards: srsCardRepository,
    coverage: coverageCalculator,
    clock: systemClock,
  }),
};
// --- end A3 repertoires: services ---

// --- http -------------------------------------------------------------------------------------------------------
const app = createApp({
  settings,
  repertoires,
  positions: {},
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
