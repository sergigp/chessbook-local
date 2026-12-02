import { createApp } from '../../application/http/app';
import type { PositionsRouterDeps } from '../../application/http/positions';
import { createAutofiller } from '../../domain/services/autofiller';
import { createCoverageCalculator } from '../../domain/services/coverage-calculator';
import { createEvaluationFinder } from '../../domain/services/evaluation-finder';
import { createEvaluationRecorder } from '../../domain/services/evaluation-recorder';
import { createGamePerformanceReporter } from '../../domain/services/game-performance-reporter';
import { createGameRatingsDetector } from '../../domain/services/game-ratings-detector';
import { createGameRepertoireImporter } from '../../domain/services/game-repertoire-importer';
import { createGameReviewer } from '../../domain/services/game-reviewer';
import { createGameSynchronizer } from '../../domain/services/game-synchronizer';
import { createModelGameFinder } from '../../domain/services/model-game-finder';
import { createMoveEditor } from '../../domain/services/move-editor';
import { createPgnExporter } from '../../domain/services/pgn-exporter';
import { createPgnImporter } from '../../domain/services/pgn-importer';
import { createPlanFinder } from '../../domain/services/plan-finder';
import { createPositionReporter } from '../../domain/services/position-reporter';
import { createPracticeAnswerer } from '../../domain/services/practice-answerer';
import { createPracticeHinter } from '../../domain/services/practice-hinter';
import { createPracticeOverviewReader } from '../../domain/services/practice-overview-reader';
import { createPracticeResetter } from '../../domain/services/practice-resetter';
import { createPracticeScopeLoader } from '../../domain/services/practice-scope-loader';
import { createPracticeSessionReader } from '../../domain/services/practice-session-reader';
import { createPracticeSessionStarter } from '../../domain/services/practice-session-starter';
import { createRepertoireManager } from '../../domain/services/repertoire-manager';
import { createRepertoireOverviewer } from '../../domain/services/repertoire-overviewer';
import { createSettingsManager } from '../../domain/services/settings-manager';
import { createTreeBuilder } from '../../domain/services/tree-builder';
import { createTrimmer } from '../../domain/services/trimmer';
import type { GameSource } from '../client/game-source';
import { createInMemoryRemovedMoveStash } from '../repositories/in-memory-removed-move-stash';
import { createSqliteCoverageCacheRepository } from '../repositories/sqlite-coverage-cache-repository';
import { createSqliteDailyActivityRepository } from '../repositories/sqlite-daily-activity-repository';
import { createSqliteGameRepository } from '../repositories/sqlite-game-repository';
import { createSqliteNoteRepository } from '../repositories/sqlite-note-repository';
import { createSqlitePracticeSessionRepository } from '../repositories/sqlite-practice-session-repository';
import { createSqliteRepertoireMoveRepository } from '../repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../repositories/sqlite-repertoire-repository';
import { createSqliteReviewLogRepository } from '../repositories/sqlite-review-log-repository';
import { createSqliteSettingsRepository } from '../repositories/sqlite-settings-repository';
import { createSqliteSrsCardRepository } from '../repositories/sqlite-srs-card-repository';
import { fixedClock } from '../shared/clock';
import type { Database } from '../shared/database';
import { sequentialIds, type IdGenerator } from '../shared/id-generator';
import { testDatabase } from '../shared/test-database';
import { createSqliteTransactor } from '../shared/transactor';
import { fakeEvaluator } from './fake-evaluator';
import { fakeExplorerClient } from './fake-explorer-client';
import { fakeGameSource } from './fake-game-source';
import { fakeOpeningBook } from './fake-opening-book';
import { fakeStudyClient } from './fake-study-client';

export const TEST_APP_NOW = '2026-12-01T12:00:00.000Z';

export interface TestAppOptions {
  readonly explorer?: ReturnType<typeof fakeExplorerClient>;
  readonly evaluator?: ReturnType<typeof fakeEvaluator>;
  readonly openingBook?: ReturnType<typeof fakeOpeningBook>;
  readonly studies?: ReturnType<typeof fakeStudyClient>;
  /** default: empty lichess + chesscom fake sources */
  readonly gameSources?: readonly GameSource[];
  /** default: fixed at `TEST_APP_NOW` */
  readonly clock?: ReturnType<typeof fixedClock>;
  /** default: id-1, id-2, … */
  readonly ids?: IdGenerator;
  /** practice shuffling; default always 0 */
  readonly random?: () => number;
}

export interface TestApp {
  readonly app: ReturnType<typeof createApp>;
  readonly db: Database;
  readonly explorer: ReturnType<typeof fakeExplorerClient>;
  readonly evaluator: ReturnType<typeof fakeEvaluator>;
  readonly openingBook: ReturnType<typeof fakeOpeningBook>;
  readonly studies: ReturnType<typeof fakeStudyClient>;
  readonly gameSources: readonly GameSource[];
  readonly clock: ReturnType<typeof fixedClock>;
}

/**
 * The whole HTTP app (`createApp`) wired like `main.ts`, over a fresh `testDatabase()` and the hand-written fakes for
 * every external service. For tests outside the server package (web screen tests) that need the real API; server
 * route tests keep building only the router they exercise. Every fake is overridable and returned for configuring.
 *
 * @example const { app, explorer } = await createTestApp(); explorer.setLichess(epd, position);
 */
export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const db = await testDatabase();
  const explorer = options.explorer ?? fakeExplorerClient();
  const evaluator = options.evaluator ?? fakeEvaluator();
  const openingBook = options.openingBook ?? fakeOpeningBook();
  const studies = options.studies ?? fakeStudyClient();
  const gameSources = options.gameSources ?? [fakeGameSource('lichess'), fakeGameSource('chesscom')];
  const clock = options.clock ?? fixedClock(TEST_APP_NOW);
  const ids = options.ids ?? sequentialIds();
  const random = options.random ?? (() => 0);

  const settingsRepository = createSqliteSettingsRepository(db);
  const repertoireRepository = createSqliteRepertoireRepository(db);
  const repertoireMoveRepository = createSqliteRepertoireMoveRepository(db);
  const noteRepository = createSqliteNoteRepository(db);
  const srsCardRepository = createSqliteSrsCardRepository(db);
  const gameRepository = createSqliteGameRepository(db);

  const gameReviewer = createGameReviewer({
    games: gameRepository,
    repertoires: repertoireRepository,
    repertoireMoves: repertoireMoveRepository,
    srsCards: srsCardRepository,
    settings: settingsRepository,
    explorer,
    openingBook,
    clock,
  });
  const coverage = createCoverageCalculator({
    repertoires: repertoireRepository,
    moves: repertoireMoveRepository,
    settings: settingsRepository,
    cache: createSqliteCoverageCacheRepository(db),
    explorer,
    openings: openingBook,
    clock,
  });
  const practiceSessions = createSqlitePracticeSessionRepository(db);
  const practiceActivity = createSqliteDailyActivityRepository(db);
  const scopes = createPracticeScopeLoader({
    repertoires: repertoireRepository,
    moves: repertoireMoveRepository,
    cards: srsCardRepository,
    settings: settingsRepository,
    explorer,
  });
  const positions: PositionsRouterDeps = {
    reporter: createPositionReporter({
      repertoires: repertoireRepository,
      moves: repertoireMoveRepository,
      notes: noteRepository,
      settings: settingsRepository,
      explorer,
      evaluator,
      openings: openingBook,
      incidence: async (repertoire, epd) => (await coverage.analyse(repertoire)).analysis.positions[epd]?.incidence,
    }),
    evaluations: createEvaluationFinder(evaluator),
    evaluationRecorder: createEvaluationRecorder(evaluator),
    plans: createPlanFinder({ explorer }),
    modelGames: createModelGameFinder({ explorer }),
  };

  const app = createApp({
    settings: createSettingsManager(settingsRepository),
    repertoires: {
      manager: createRepertoireManager({ repertoires: repertoireRepository, ids, clock }),
      coverage,
      overviewer: createRepertoireOverviewer({
        repertoires: repertoireRepository,
        cards: srsCardRepository,
        coverage,
        explorer,
        evaluator,
        clock,
      }),
      moveEditor: createMoveEditor({
        repertoires: repertoireRepository,
        moves: repertoireMoveRepository,
        notes: noteRepository,
        transactor: createSqliteTransactor(db),
        stash: createInMemoryRemovedMoveStash({ ids, clock }),
        ids,
        clock,
      }),
      autofiller: createAutofiller({
        repertoires: repertoireRepository,
        moves: repertoireMoveRepository,
        coverage,
        explorer,
        evaluator,
        ids,
        clock,
      }),
      trimmer: createTrimmer({ repertoires: repertoireRepository, moves: repertoireMoveRepository, coverage }),
      treeBuilder: createTreeBuilder({ repertoires: repertoireRepository, cards: srsCardRepository, coverage, clock }),
    },
    positions,
    practice: {
      starter: createPracticeSessionStarter({
        scopes,
        sessions: practiceSessions,
        activity: practiceActivity,
        settings: settingsRepository,
        openingBook,
        clock,
        ids,
        random,
      }),
      answerer: createPracticeAnswerer({
        scopes,
        sessions: practiceSessions,
        transactor: createSqliteTransactor(db),
        openingBook,
        clock,
        random,
      }),
      hinter: createPracticeHinter({ scopes, sessions: practiceSessions, notes: noteRepository, openingBook }),
      reader: createPracticeSessionReader({ sessions: practiceSessions, openingBook }),
      overview: createPracticeOverviewReader({
        scopes,
        activity: practiceActivity,
        settings: settingsRepository,
        clock,
      }),
      resetter: createPracticeResetter({
        cards: srsCardRepository,
        logs: createSqliteReviewLogRepository(db),
        sessions: practiceSessions,
      }),
    },
    imports: {
      importer: createPgnImporter({
        repertoires: repertoireRepository,
        transactor: createSqliteTransactor(db),
        studies,
        clock,
        ids,
      }),
      exporter: createPgnExporter({
        repertoires: repertoireRepository,
        moves: repertoireMoveRepository,
        notes: noteRepository,
      }),
    },
    games: {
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
        clock,
        ids,
      }),
    },
  });
  return { app, db, explorer, evaluator, openingBook, studies, gameSources, clock };
}
