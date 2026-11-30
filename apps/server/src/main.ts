import { serve } from '@hono/node-server';
import { resolve } from 'node:path';
import { createApp } from './application/http/app';
import { createSettingsManager } from './domain/services/settings-manager';
import { createSqliteSettingsRepository } from './infrastructure/repositories/sqlite-settings-repository';
import { openDatabase } from './infrastructure/shared/database';
// --- practice (A4) imports ---
import { createPracticeAnswerer } from './domain/services/practice-answerer';
import { createPracticeHinter } from './domain/services/practice-hinter';
import { createPracticeOverviewReader } from './domain/services/practice-overview-reader';
import { createPracticeResetter } from './domain/services/practice-resetter';
import { createPracticeScopeLoader } from './domain/services/practice-scope-loader';
import { createPracticeSessionReader } from './domain/services/practice-session-reader';
import { createPracticeSessionStarter } from './domain/services/practice-session-starter';
import { createSqliteDailyActivityRepository } from './infrastructure/repositories/sqlite-daily-activity-repository';
import { createSqliteNoteRepository } from './infrastructure/repositories/sqlite-note-repository';
import { createSqlitePracticeSessionRepository } from './infrastructure/repositories/sqlite-practice-session-repository';
import { createSqliteRepertoireMoveRepository } from './infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from './infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteReviewLogRepository } from './infrastructure/repositories/sqlite-review-log-repository';
import { createSqliteSrsCardRepository } from './infrastructure/repositories/sqlite-srs-card-repository';
import { systemClock } from './infrastructure/shared/clock';
import { randomIds } from './infrastructure/shared/id-generator';
import { fakeExplorerClient } from './infrastructure/testing/fake-explorer-client';
import { fakeOpeningBook } from './infrastructure/testing/fake-opening-book';
// --- end practice (A4) imports ---

const port = Number(process.env.PORT ?? 4317);
const databasePath = process.env.DATABASE_PATH ?? resolve(import.meta.dirname, '../../../data/chessbook.sqlite');

const db = await openDatabase(databasePath);

// --- repositories -----------------------------------------------------------------------------------------------
const settingsRepository = createSqliteSettingsRepository(db);

// --- infrastructure clients (A2, A6) ----------------------------------------------------------------------------

// --- domain services --------------------------------------------------------------------------------------------
const settings = createSettingsManager(settingsRepository);
await seedUsernames();

// --- practice (A4) ----------------------------------------------------------------------------------------------
// TODO(C): replace the placeholder explorer / opening book with A2's cached Lichess explorer client and TSV book.
const practiceExplorer = fakeExplorerClient();
const practiceOpeningBook = fakeOpeningBook();
const practiceSessions = createSqlitePracticeSessionRepository(db);
const practiceCards = createSqliteSrsCardRepository(db);
const practiceLogs = createSqliteReviewLogRepository(db);
const practiceActivity = createSqliteDailyActivityRepository(db);
const practiceScopes = createPracticeScopeLoader({
  repertoires: createSqliteRepertoireRepository(db),
  moves: createSqliteRepertoireMoveRepository(db),
  cards: practiceCards,
  settings: settingsRepository,
  explorer: practiceExplorer,
});
const practice = {
  starter: createPracticeSessionStarter({
    scopes: practiceScopes,
    sessions: practiceSessions,
    activity: practiceActivity,
    settings: settingsRepository,
    openingBook: practiceOpeningBook,
    clock: systemClock,
    ids: randomIds,
    random: Math.random,
  }),
  answerer: createPracticeAnswerer({
    scopes: practiceScopes,
    sessions: practiceSessions,
    cards: practiceCards,
    logs: practiceLogs,
    activity: practiceActivity,
    openingBook: practiceOpeningBook,
    clock: systemClock,
    random: Math.random,
  }),
  hinter: createPracticeHinter({
    scopes: practiceScopes,
    sessions: practiceSessions,
    notes: createSqliteNoteRepository(db),
    openingBook: practiceOpeningBook,
  }),
  reader: createPracticeSessionReader({ sessions: practiceSessions, openingBook: practiceOpeningBook }),
  overview: createPracticeOverviewReader({
    scopes: practiceScopes,
    activity: practiceActivity,
    settings: settingsRepository,
    clock: systemClock,
  }),
  resetter: createPracticeResetter({ cards: practiceCards, logs: practiceLogs, sessions: practiceSessions }),
};
// --- end practice (A4) ------------------------------------------------------------------------------------------

// --- http -------------------------------------------------------------------------------------------------------
const app = createApp({
  settings,
  repertoires: {},
  positions: {},
  practice,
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
