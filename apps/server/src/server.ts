import { existsSync } from 'node:fs';
import { createApp } from './application/http/app';
import { createRootApp } from './application/http/web-serving';
import { createGamePerformanceReporter } from './domain/services/game-performance-reporter';
import { createGameRatingsDetector } from './domain/services/game-ratings-detector';
import { createGameRepertoireImporter } from './domain/services/game-repertoire-importer';
import { createGameReviewer } from './domain/services/game-reviewer';
import { createGameSynchronizer } from './domain/services/game-synchronizer';
import { createPgnExporter } from './domain/services/pgn-exporter';
import { createPgnImporter } from './domain/services/pgn-importer';
import { createSettingsManager, type SettingsManager } from './domain/services/settings-manager';
import { createChesscomGameSource } from './infrastructure/client/chesscom-game-source';
import { createLichessGameSource } from './infrastructure/client/lichess-game-source';
import { createLichessStudyClient } from './infrastructure/client/lichess-study-client';
import { createSqliteGameRepository } from './infrastructure/repositories/sqlite-game-repository';
import { createSqliteNoteRepository } from './infrastructure/repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from './infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from './infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteSettingsRepository } from './infrastructure/repositories/sqlite-settings-repository';
import { createSqliteSrsCardRepository } from './infrastructure/repositories/sqlite-srs-card-repository';
import { createInMemoryRemovedMoveStash } from './infrastructure/repositories/in-memory-removed-move-stash';
import { systemClock } from './infrastructure/shared/clock';
import { openDatabase } from './infrastructure/shared/database';
import { randomIds } from './infrastructure/shared/id-generator';
import { createRateLimiter } from './infrastructure/shared/rate-limiter';
import { createSqliteTransactor } from './infrastructure/shared/transactor';
import type { PositionsRouterDeps } from './application/http/positions';
import { createEvaluationFinder } from './domain/services/evaluation-finder';
import { createEvaluationRecorder } from './domain/services/evaluation-recorder';
import { createModelGameFinder } from './domain/services/model-game-finder';
import { createPlanFinder } from './domain/services/plan-finder';
import { createPositionReporter } from './domain/services/position-reporter';
import { createCloudEvalEvaluator } from './infrastructure/repositories/cloud-eval-evaluator';
import { createLichessExplorerClient } from './infrastructure/repositories/lichess-explorer-client';
import { loadTsvOpeningBook } from './infrastructure/repositories/tsv-opening-book';
import { createUciLocalEngine } from './infrastructure/repositories/uci-local-engine';
import { createPracticeAnswerer } from './domain/services/practice-answerer';
import { createPracticeHinter } from './domain/services/practice-hinter';
import { createPracticeOverviewReader } from './domain/services/practice-overview-reader';
import { createPracticeResetter } from './domain/services/practice-resetter';
import { createPracticeScopeLoader } from './domain/services/practice-scope-loader';
import { createPracticeSessionReader } from './domain/services/practice-session-reader';
import { createPracticeSessionStarter } from './domain/services/practice-session-starter';
import { createSqliteDailyActivityRepository } from './infrastructure/repositories/sqlite-daily-activity-repository';
import { createSqlitePracticeSessionRepository } from './infrastructure/repositories/sqlite-practice-session-repository';
import { createSqliteReviewLogRepository } from './infrastructure/repositories/sqlite-review-log-repository';
import { createAutofiller } from './domain/services/autofiller';
import { createCoverageCalculator } from './domain/services/coverage-calculator';
import { createMoveEditor } from './domain/services/move-editor';
import { createRepertoireManager } from './domain/services/repertoire-manager';
import { createRepertoireOverviewer } from './domain/services/repertoire-overviewer';
import { createTreeBuilder } from './domain/services/tree-builder';
import { createTrimmer } from './domain/services/trimmer';
import { createSqliteCoverageCacheRepository } from './infrastructure/repositories/sqlite-coverage-cache-repository';
import type { Hono } from 'hono';
import type { ServerConfig } from './server-config';

/** Lichess explorer and cloud eval: one queue each, one request in flight per queue, at least this far apart. */
const LICHESS_SPACING_MS = 300;

export interface Server {
  /** Root app: the API plus, when built, the web app */
  readonly app: Hono;
  /** Closes the database. */
  close(): Promise<void>;
}

export interface ServerOptions {
  readonly warn?: ((message: string) => void) | undefined;
}

/** Composition root: opens and migrates the database, wires every service and returns the app, not yet listening. */
export async function buildServer(config: ServerConfig, options: ServerOptions = {}): Promise<Server> {
  const warn = options.warn ?? ((message: string) => console.warn(message));
  const { lichessToken: token, urls } = config;
  const db = await openDatabase(config.databasePath);

  // --- repositories -----------------------------------------------------------------------------------------------
  const settingsRepository = createSqliteSettingsRepository(db);
  const repertoireRepository = createSqliteRepertoireRepository(db);
  const repertoireMoveRepository = createSqliteRepertoireMoveRepository(db);
  const noteRepository = createSqliteNoteRepository(db);
  const srsCardRepository = createSqliteSrsCardRepository(db);
  const coverageCacheRepository = createSqliteCoverageCacheRepository(db);
  const gameRepository = createSqliteGameRepository(db);

  // --- infrastructure clients -------------------------------------------------------------------------------------
  const studyClient = createLichessStudyClient({ token, baseUrl: urls.lichessApi });
  const gameSources = [
    createLichessGameSource({ token, baseUrl: urls.lichessApi }),
    createChesscomGameSource({ baseUrl: urls.chesscomApi }),
  ];
  const explorer = createLichessExplorerClient({
    db,
    rateLimiter: createRateLimiter(LICHESS_SPACING_MS),
    token,
    baseUrl: urls.lichessExplorer,
  });
  const evaluator = createCloudEvalEvaluator({
    db,
    rateLimiter: createRateLimiter(LICHESS_SPACING_MS),
    token,
    baseUrl: urls.lichessApi,
    localEngine: config.stockfishPath ? createUciLocalEngine(config.stockfishPath) : undefined,
  });
  const openingBook = await loadTsvOpeningBook();

  // --- domain services --------------------------------------------------------------------------------------------
  const settings = createSettingsManager(settingsRepository);
  const pgnRepositories = { repertoires: repertoireRepository, moves: repertoireMoveRepository, notes: noteRepository };
  const pgnImporter = createPgnImporter({
    repertoires: repertoireRepository,
    transactor: createSqliteTransactor(db),
    studies: studyClient,
    clock: systemClock,
    ids: randomIds,
  });
  const pgnExporter = createPgnExporter(pgnRepositories);
  const gameReviewer = createGameReviewer({
    games: gameRepository,
    repertoires: repertoireRepository,
    repertoireMoves: repertoireMoveRepository,
    srsCards: srsCardRepository,
    settings: settingsRepository,
    explorer,
    openingBook,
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
    performance: createGamePerformanceReporter(gameRepository, settingsRepository, openingBook),
    ratings: createGameRatingsDetector(gameSources, settingsRepository),
    importer: createGameRepertoireImporter({
      games: gameRepository,
      repertoires: repertoireRepository,
      repertoireMoves: repertoireMoveRepository,
      settings: settingsRepository,
      clock: systemClock,
      ids: randomIds,
    }),
  };
  await seedUsernames(settings, config, warn);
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
    explorer,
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
      explorer,
      evaluator,
      clock: systemClock,
    }),
    moveEditor: createMoveEditor({
      repertoires: repertoireRepository,
      moves: repertoireMoveRepository,
      notes: noteRepository,
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ ids: randomIds, clock: systemClock }),
      ids: randomIds,
      clock: systemClock,
    }),
    autofiller: createAutofiller({
      repertoires: repertoireRepository,
      moves: repertoireMoveRepository,
      coverage: coverageCalculator,
      explorer,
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

  // --- practice (A4) ----------------------------------------------------------------------------------------------
  const practiceSessions = createSqlitePracticeSessionRepository(db);
  const practiceCards = srsCardRepository;
  const practiceLogs = createSqliteReviewLogRepository(db);
  const practiceActivity = createSqliteDailyActivityRepository(db);
  const practiceScopes = createPracticeScopeLoader({
    repertoires: repertoireRepository,
    moves: repertoireMoveRepository,
    cards: practiceCards,
    settings: settingsRepository,
    explorer,
  });
  const practice = {
    starter: createPracticeSessionStarter({
      scopes: practiceScopes,
      sessions: practiceSessions,
      activity: practiceActivity,
      settings: settingsRepository,
      openingBook: openingBook,
      clock: systemClock,
      ids: randomIds,
      random: Math.random,
    }),
    answerer: createPracticeAnswerer({
      scopes: practiceScopes,
      sessions: practiceSessions,
      transactor: createSqliteTransactor(db),
      openingBook: openingBook,
      clock: systemClock,
      random: Math.random,
    }),
    hinter: createPracticeHinter({
      scopes: practiceScopes,
      sessions: practiceSessions,
      notes: noteRepository,
      openingBook: openingBook,
    }),
    reader: createPracticeSessionReader({ sessions: practiceSessions, openingBook: openingBook }),
    overview: createPracticeOverviewReader({
      scopes: practiceScopes,
      activity: practiceActivity,
      settings: settingsRepository,
      clock: systemClock,
    }),
    resetter: createPracticeResetter({ cards: practiceCards, logs: practiceLogs, sessions: practiceSessions }),
  };
  // --- end practice (A4) ------------------------------------------------------------------------------------------

  const positions: PositionsRouterDeps = {
    reporter: createPositionReporter({
      repertoires: repertoireRepository,
      moves: repertoireMoveRepository,
      notes: noteRepository,
      settings: settingsRepository,
      explorer,
      evaluator,
      openings: openingBook,
      incidence: async (repertoire, epd) =>
        (await coverageCalculator.analyse(repertoire)).analysis.positions[epd]?.incidence,
    }),
    evaluations: createEvaluationFinder(evaluator),
    evaluationRecorder: createEvaluationRecorder(evaluator),
    plans: createPlanFinder({ explorer }),
    modelGames: createModelGameFinder({ explorer }),
  };

  // --- http -----------------------------------------------------------------------------------------------------
  const app = createApp({
    settings,
    repertoires,
    positions,
    practice,
    imports: { importer: pgnImporter, exporter: pgnExporter },
    games,
  });
  // Serves the built web app (pnpm build) so `pnpm start` is a single process on one port.
  const root = createRootApp(app, existsSync(config.webDistDir) ? config.webDistDir : undefined);
  return { app: root, close: () => db.destroy() };
}

async function seedUsernames(settings: SettingsManager, config: ServerConfig, warn: (message: string) => void) {
  const { ignored } = await settings.seedUsernames({
    chesscomUsername: config.chesscomUsername,
    lichessUsername: config.lichessUsername,
  });
  const envNames = { chesscomUsername: 'CHESSCOM_USERNAME', lichessUsername: 'LICHESS_USERNAME' } as const;
  for (const key of ignored) warn(`ignoring ${envNames[key]}: not a valid username`);
}
