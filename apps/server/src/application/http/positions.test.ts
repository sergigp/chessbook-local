import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { PositionReport } from '@chessbook/domain/explorer/position-report';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import { createEvaluationFinder } from '../../domain/services/evaluation-finder';
import { createEvaluationRecorder } from '../../domain/services/evaluation-recorder';
import { createModelGameFinder } from '../../domain/services/model-game-finder';
import { createPlanFinder } from '../../domain/services/plan-finder';
import { createPositionReporter, type PositionReporterDeps } from '../../domain/services/position-reporter';
import type { Evaluator } from '../../domain/services/evaluator';
import { createSqliteNoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteSettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import { loadTsvOpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import type { Database } from '../../infrastructure/shared/database';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { fakeEvaluator } from '../../infrastructure/testing/fake-evaluator';
import { fakeExplorerClient } from '../../infrastructure/testing/fake-explorer-client';
import { fakeOpeningBook } from '../../infrastructure/testing/fake-opening-book';
import { settledOnlyBudget } from '../../infrastructure/testing/fake-time-budget';
import {
  recordedEvaluator,
  recordedExplorerClient,
  recordedMasterGamePgns,
} from '../../infrastructure/testing/recorded-explorer';
import { openDatabaseUnmigrated } from '../../infrastructure/testing/unmigrated-database';
import { positionsRouter, type PositionsRouterDeps } from './positions';

const REPERTOIRE_ID = 'rep-1' as RepertoireId;
const OPEN_GAME = epd(['e2e4', 'e7e5']);
const AFTER_NF3 = epd(['e2e4', 'e7e5', 'g1f3']);
const AFTER_BC4 = epd(['e2e4', 'e7e5', 'f1c4']);
const AFTER_F4 = epd(['e2e4', 'e7e5', 'f2f4']);
const AFTER_D4 = epd(['e2e4', 'e7e5', 'd2d4']);
const AFTER_QH5 = epd(['e2e4', 'e7e5', 'd1h5']);
const AFTER_NC3 = epd(['e2e4', 'e7e5', 'b1c3']);
const AFTER_E4 = epd(['e2e4']);
const ITALIAN = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'];

describe('positions routes', () => {
  it('should report a position with statistics, evaluations, badges and saved moves', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    const explorer = fakeExplorerClient({
      lichess: { [OPEN_GAME]: openGameBand() },
      masters: { [OPEN_GAME]: openGameMasters() },
    });
    const evaluator = fakeEvaluator({
      [OPEN_GAME]: cloud(35),
      [AFTER_NF3]: cloud(30),
      [AFTER_BC4]: cloud(20),
      [AFTER_F4]: cloud(-45),
      [AFTER_D4]: cloud(0),
      [AFTER_QH5]: cloud(-200),
    });
    const openings = fakeOpeningBook({
      [OPEN_GAME]: { eco: 'C20', name: "King's Pawn Game" },
      [AFTER_NF3]: { eco: 'C40', name: "King's Knight Opening" },
    });
    await repertoires.insert(repertoire('white'));
    await moves.insert([
      savedMove({ id: RepertoireMoveId.parse('m-1'), uci: 'g1f3', san: 'Nf3', epdAfter: AFTER_NF3 }),
      savedMove({ id: RepertoireMoveId.parse('m-2'), uci: 'b1c3', san: 'Nc3', epdAfter: AFTER_NC3, source: 'import' }),
    ]);
    await notes.save({
      repertoireId: REPERTOIRE_ID,
      epd: OPEN_GAME,
      uci: 'g1f3' as Uci,
      text: NoteText.parse('Main line'),
    });
    const reporter = positionReporterWith(db, { repertoires, moves, notes, explorer, evaluator, openings });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=e2e4,e7e5`);

    const candidate = {
      openingName: undefined,
      eco: undefined,
      evaluationPending: false,
      badges: [],
      inRepertoire: false,
    };
    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        epd: OPEN_GAME,
        line: ['e2e4', 'e7e5'],
        sanLine: ['e4', 'e5'],
        sideToMove: 'white',
        myTurn: true,
        openingName: "King's Pawn Game",
        eco: 'C20',
        results: { white: 50_000, draws: 10_000, black: 42_000 },
        masterResults: { white: 4_000, draws: 4_000, black: 2_000 },
        evaluation: cloud(35),
        evaluationPending: false,
        savedMoves: [
          {
            uci: 'g1f3',
            san: 'Nf3',
            epdAfter: AFTER_NF3,
            mine: true,
            source: 'manual',
            disabled: false,
            note: 'Main line',
          },
          { uci: 'b1c3', san: 'Nc3', epdAfter: AFTER_NC3, mine: true, source: 'import', disabled: false },
        ],
        candidates: [
          {
            ...candidate,
            uci: 'g1f3',
            san: 'Nf3',
            epdAfter: AFTER_NF3,
            openingName: "King's Knight Opening",
            eco: 'C40',
            games: 60_000,
            moveProbability: 60_000 / 102_000,
            masterGames: 9_000,
            masterShare: 0.9,
            peer: { white: 30_000, draws: 6_000, black: 24_000 },
            peerScore: 0.55,
            evaluation: cloud(30),
            inRepertoire: true,
          },
          {
            ...candidate,
            uci: 'f1c4',
            san: 'Bc4',
            epdAfter: AFTER_BC4,
            games: 37_000,
            moveProbability: 37_000 / 102_000,
            masterGames: 500,
            masterShare: 0.05,
            peer: { white: 18_000, draws: 3_000, black: 16_000 },
            peerScore: 19_500 / 37_000,
            evaluation: cloud(20),
          },
          {
            ...candidate,
            uci: 'f2f4',
            san: 'f4',
            epdAfter: AFTER_F4,
            openingName: "King's Gambit",
            eco: 'C30',
            games: 2_500,
            moveProbability: 2_500 / 102_000,
            masterGames: 400,
            masterShare: 0.04,
            peer: { white: 1_500, draws: 100, black: 900 },
            peerScore: 0.62,
            evaluation: cloud(-45),
            badges: ['dubious'],
          },
          {
            ...candidate,
            uci: 'd2d4',
            san: 'd4',
            epdAfter: AFTER_D4,
            games: 2_000,
            moveProbability: 2_000 / 102_000,
            masterGames: 100,
            masterShare: 0.01,
            peer: { white: 1_200, draws: 100, black: 700 },
            peerScore: 0.625,
            evaluation: cloud(0),
            badges: ['hidden-gem'],
          },
          {
            ...candidate,
            uci: 'd1h5',
            san: 'Qh5',
            epdAfter: AFTER_QH5,
            games: 500,
            moveProbability: 500 / 102_000,
            masterGames: 0,
            masterShare: 0,
            peer: { white: 200, draws: 0, black: 300 },
            peerScore: 0.4,
            evaluation: cloud(-200),
            badges: ['mistake'],
          },
          {
            ...candidate,
            uci: 'b1c3',
            san: 'Nc3',
            epdAfter: AFTER_NC3,
            games: 0,
            moveProbability: 0,
            masterGames: 0,
            masterShare: 0,
            peer: { white: 0, draws: 0, black: 0 },
            evaluationPending: true,
            inRepertoire: true,
          },
        ],
        pending: false,
      },
    });
    expect({ prefetchedEvaluations: evaluator.prefetched, prefetchedExplorer: explorer.prefetched }).toEqual({
      prefetchedEvaluations: [AFTER_NC3],
      prefetchedExplorer: [],
    });
  });

  it('should report the onboarding position from recorded explorer data', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const explorer = recordedExplorerClient();
    const evaluator = recordedEvaluator();
    const openings = await loadTsvOpeningBook();
    await repertoires.insert(repertoire('white'));
    const reporter = positionReporterWith(db, { repertoires, explorer, evaluator, openings });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=${ITALIAN.join(',')}`);

    const { candidates, ...report } = (await response.json()) as PositionReport;
    const topCandidates = candidates.slice(0, 4).map(({ san, evaluation }) => ({ san, evaluation }));
    expect({ status: response.status, body: { ...report, candidates: topCandidates } }).toEqual({
      status: 200,
      body: {
        ...emptyReport(ITALIAN, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']),
        openingName: 'Italian Game: Giuoco Piano',
        eco: 'C50',
        results: { white: 19_439_649, draws: 1_533_968, black: 18_346_807 },
        masterResults: { white: 7_305, draws: 13_742, black: 5_932 },
        evaluation: { cp: 27, depth: 55, bestUci: 'c2c3', source: 'cloud' },
        candidates: [
          { san: 'c3', evaluation: { cp: 27, depth: 54, bestUci: 'g8f6', source: 'cloud' } },
          { san: 'd3', evaluation: { cp: 20, depth: 54, bestUci: 'g8f6', source: 'cloud' } },
          { san: 'O-O', evaluation: { cp: 20, depth: 54, bestUci: 'g8f6', source: 'cloud' } },
          { san: 'Nc3', evaluation: { cp: 18, depth: 54, bestUci: 'g8f6', source: 'cloud' } },
        ],
      },
    });
  });

  it('should report an opponent turn with the opening name of the explorer', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const band: ExplorerPosition = { ...emptyPosition(), openingName: "King's Pawn Game", eco: 'B00' };
    const explorer = fakeExplorerClient({ lichess: { [AFTER_E4]: band }, masters: { [AFTER_E4]: emptyPosition() } });
    const evaluator = fakeEvaluator({ [AFTER_E4]: cloud(20) });
    await repertoires.insert(repertoire('white'));
    const reporter = positionReporterWith(db, { repertoires, explorer, evaluator });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=e2e4`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { ...emptyReport(['e2e4'], ['e4']), openingName: "King's Pawn Game", eco: 'B00', evaluation: cloud(20) },
    });
  });

  it('should report pending and fetch in the background if the explorer has no data yet', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const explorer = fakeExplorerClient();
    await repertoires.insert(repertoire('black'));
    const reporter = positionReporterWith(db, { repertoires, explorer });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { ...emptyReport([], []), myTurn: false, evaluationPending: true, pending: true },
    });
    expect(explorer.prefetched).toEqual([
      {
        source: 'lichess',
        epd: START_EPD,
        band: { key: '1400,1600|blitz,rapid', ratings: [1400, 1600], speeds: ['blitz', 'rapid'] },
      },
      { source: 'masters', epd: START_EPD },
    ]);
  });

  it('should report a pending position evaluation when it misses the network budget', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const explorer = fakeExplorerClient({
      lichess: { [AFTER_E4]: emptyPosition() },
      masters: { [AFTER_E4]: emptyPosition() },
    });
    const evaluator = slowEvaluator();
    await repertoires.insert(repertoire('white'));
    const reporter = positionReporterWith(db, { repertoires, explorer, evaluator });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=e2e4`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { ...emptyReport(['e2e4'], ['e4']), evaluationPending: true },
    });
  });

  it('should report the incidence of the position within the repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const incidences: Record<string, number> = { [START_EPD]: 1 };
    await repertoires.insert(repertoire('black'));
    const reporter = positionReporterWith(db, {
      repertoires,
      incidence: async (_repertoire, position) => incidences[position],
    });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { ...emptyReport([], []), myTurn: false, evaluationPending: true, pending: true, incidence: 1 },
    });
  });

  it('should fail to report an unknown repertoire', async () => {
    const db = await testDatabase();
    const reporter = positionReporterWith(db, {});
    const app = positionsRouterWith({ reporter });

    const response = await app.request('/report?repertoireId=missing&line=e2e4');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Repertoire missing not found' },
    });
  });

  it('should fail to report an illegal line', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(repertoire('white'));
    const reporter = positionReporterWith(db, { repertoires });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=e2e4,e2e4`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Illegal line' },
    });
  });

  it('should fail to report a malformed line', async () => {
    const reporter = positionReporterWith(await openDatabaseUnmigrated(), {});
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=e2e4,castle`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid line' },
    });
  });

  it('should return a cached evaluation', async () => {
    const evaluator = fakeEvaluator({ [AFTER_E4]: cloud(20) });
    const app = positionsRouterWith({ evaluations: createEvaluationFinder(evaluator) });

    const response = await app.request('/evaluation?line=e2e4');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { evaluation: cloud(20), pending: false },
    });
    expect(evaluator.prefetched).toEqual([]);
  });

  it('should queue a missing evaluation', async () => {
    const evaluator = fakeEvaluator();
    const app = positionsRouterWith({ evaluations: createEvaluationFinder(evaluator) });

    const response = await app.request('/evaluation?line=');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { pending: true },
    });
    expect(evaluator.prefetched).toEqual([START_EPD]);
  });

  it('should fail to evaluate an illegal line', async () => {
    const evaluator = fakeEvaluator();
    const app = positionsRouterWith({ evaluations: createEvaluationFinder(evaluator) });

    const response = await app.request('/evaluation?line=e2e4,e2e4');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Illegal line' },
    });
    expect(evaluator.prefetched).toEqual([]);
  });

  it('should fail to evaluate a malformed line', async () => {
    const app = positionsRouterWith({ evaluations: createEvaluationFinder(fakeEvaluator()) });

    const response = await app.request('/evaluation?line=e2e4,castle');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid line' },
    });
  });

  it('should record a deeper browser evaluation', async () => {
    const evaluator = fakeEvaluator({ [START_EPD]: cloud(20) });
    const app = positionsRouterWith({ evaluationRecorder: createEvaluationRecorder(evaluator) });

    const response = await app.request('/evaluation', jsonPost({ epd: START_EPD, cp: 25, depth: 40, bestUci: 'e2e4' }));

    const browser = { cp: 25, depth: 40, bestUci: 'e2e4', source: 'browser' };
    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: browser });
    expect(evaluator.evaluations).toEqual(new Map([[START_EPD, browser]]));
  });

  it('should ignore a shallower browser evaluation', async () => {
    const evaluator = fakeEvaluator({ [START_EPD]: cloud(20) });
    const app = positionsRouterWith({ evaluationRecorder: createEvaluationRecorder(evaluator) });

    const response = await app.request('/evaluation', jsonPost({ epd: START_EPD, cp: 60, depth: 12 }));

    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: cloud(20) });
    expect(evaluator.evaluations).toEqual(new Map([[START_EPD, cloud(20)]]));
  });

  it('should record a castling best move in standard uci', async () => {
    const position = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq -' as Epd;
    const evaluator = fakeEvaluator();
    const app = positionsRouterWith({ evaluationRecorder: createEvaluationRecorder(evaluator) });

    const response = await app.request('/evaluation', jsonPost({ epd: position, cp: 10, depth: 30, bestUci: 'e1h1' }));

    const browser = { cp: 10, depth: 30, bestUci: 'e1g1', source: 'browser' };
    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: browser });
    expect(evaluator.evaluations).toEqual(new Map([[position, browser]]));
  });

  it('should fail to record a browser evaluation whose best move is illegal in the position', async () => {
    const evaluator = fakeEvaluator();
    const app = positionsRouterWith({ evaluationRecorder: createEvaluationRecorder(evaluator) });

    const response = await app.request('/evaluation', jsonPost({ epd: START_EPD, cp: 25, depth: 40, bestUci: 'e2e5' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Illegal move' },
    });
    expect(evaluator.evaluations).toEqual(new Map());
  });

  it('should fail to record an evaluation of an illegal position', async () => {
    const evaluator = fakeEvaluator();
    const app = positionsRouterWith({ evaluationRecorder: createEvaluationRecorder(evaluator) });

    const response = await app.request('/evaluation', jsonPost({ epd: '8/8/8/8/8/8/8/8 w - -', cp: 0, depth: 20 }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Illegal position' },
    });
    expect(evaluator.evaluations).toEqual(new Map());
  });

  it('should fail to record an evaluation with both centipawns and mate', async () => {
    const app = positionsRouterWith({ evaluationRecorder: createEvaluationRecorder(fakeEvaluator()) });

    const response = await app.request('/evaluation', jsonPost({ epd: START_EPD, cp: 60, mate: 2, depth: 12 }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Exactly one of cp or mate' },
    });
  });

  it('should list plans from the masters main line', async () => {
    const explorer = recordedExplorerClient();
    const app = positionsRouterWith({ plans: createPlanFinder({ explorer, budget: settledOnlyBudget() }) });

    const response = await app.request('/plans?line=e2e4,c7c5&side=white');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        plans: [
          {
            from: 'g1',
            to: 'f3',
            text: 'The kingside knight usually develops to f3',
            emphasis: 'develops to f3',
            frequency: 0.8282298664405072,
          },
          {
            from: 'b1',
            to: 'c3',
            text: 'The queenside knight usually develops to c3',
            emphasis: 'develops to c3',
            frequency: 0.36102663303101945,
          },
          { from: 'd2', to: 'd4', text: 'A common pawn move is d4', emphasis: 'd4', frequency: 0.31580101948738387 },
          {
            from: 'f3',
            to: 'd4',
            text: 'The knight on f3 generally recaptures the pawn on d4',
            emphasis: 'recaptures the pawn on d4',
            frequency: 0.2867869016856155,
          },
          { from: 'c2', to: 'c3', text: 'A common pawn move is c3', emphasis: 'c3', frequency: 0.07482009058036371 },
          {
            from: 'c1',
            to: 'e3',
            text: 'The dark-squared bishop typically develops to e3',
            emphasis: 'develops to e3',
            frequency: 0.0668378622395641,
          },
        ],
        pending: false,
      },
    });
  });

  it('should mark plans as pending when the masters line is still loading past the network budget', async () => {
    const cached = fakeExplorerClient();
    const explorer = {
      ...cached,
      masters: (position: Epd, options?: { cacheOnly?: boolean }) =>
        options?.cacheOnly ? cached.masters(position) : new Promise<never>(() => undefined),
    };
    const app = positionsRouterWith({ plans: createPlanFinder({ explorer, budget: settledOnlyBudget() }) });

    const response = await app.request('/plans?line=e2e4,c7c5&side=white');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { plans: [], pending: true },
    });
  });

  it('should fail to list plans of an illegal line', async () => {
    const app = positionsRouterWith({
      plans: createPlanFinder({ explorer: fakeExplorerClient(), budget: settledOnlyBudget() }),
    });

    const response = await app.request('/plans?side=white&line=e2e4,e2e4');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Illegal line' },
    });
  });

  it('should fail to list plans without a side', async () => {
    const app = positionsRouterWith({
      plans: createPlanFinder({ explorer: fakeExplorerClient(), budget: settledOnlyBudget() }),
    });

    const response = await app.request('/plans?line=e2e4');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid option: expected one of "white"|"black"' },
    });
  });

  it('should list model games through the position', async () => {
    const masters: ExplorerPosition = {
      ...emptyPosition(),
      topGames: [
        {
          id: 'zEaZZlau',
          uci: 'e2e4' as Uci,
          white: 'Nakamura, Hi',
          black: 'Carlsen, M.',
          whiteRating: 2816,
          blackRating: 2839,
          year: 2025,
          winner: 'black',
        },
        { id: 'AbCd1234', uci: 'd2d4' as Uci, white: 'Ding, L.', black: 'Gukesh, D.', year: 2024 },
      ],
    };
    const explorer = fakeExplorerClient({ masters: { [START_EPD]: masters } });
    const app = positionsRouterWith({ modelGames: createModelGameFinder({ explorer, budget: settledOnlyBudget() }) });

    const response = await app.request('/model-games?line=');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [
        {
          id: 'zEaZZlau',
          white: 'Nakamura, Hi',
          black: 'Carlsen, M.',
          whiteRating: 2816,
          blackRating: 2839,
          year: 2025,
          result: '0-1',
          url: 'https://lichess.org/import/master/zEaZZlau/white',
        },
        {
          id: 'AbCd1234',
          white: 'Ding, L.',
          black: 'Gukesh, D.',
          year: 2024,
          result: '1/2-1/2',
          url: 'https://lichess.org/import/master/AbCd1234/white',
        },
      ],
    });
  });

  it('should list no model games when masters data takes longer than the network budget', async () => {
    const cached = fakeExplorerClient();
    const explorer = {
      ...cached,
      masters: (position: Epd, options?: { cacheOnly?: boolean }) =>
        options?.cacheOnly ? cached.masters(position) : new Promise<never>(() => undefined),
    };
    const app = positionsRouterWith({ modelGames: createModelGameFinder({ explorer, budget: settledOnlyBudget() }) });

    const response = await app.request('/model-games?line=');

    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: [] });
  });

  it('should fail to list model games of an illegal line', async () => {
    const app = positionsRouterWith({
      modelGames: createModelGameFinder({ explorer: fakeExplorerClient(), budget: settledOnlyBudget() }),
    });

    const response = await app.request('/model-games?line=e2e4,e2e4');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Illegal line' },
    });
  });

  it('should fail to list model games of a malformed line', async () => {
    const app = positionsRouterWith({
      modelGames: createModelGameFinder({ explorer: fakeExplorerClient(), budget: settledOnlyBudget() }),
    });

    const response = await app.request('/model-games?line=e2e4,castle');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid line' },
    });
  });

  it('should return a model game with its pgn', async () => {
    const explorer = recordedExplorerClient();
    const app = positionsRouterWith({ modelGames: createModelGameFinder({ explorer, budget: settledOnlyBudget() }) });

    const response = await app.request('/model-games/zEaZZlau');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        id: 'zEaZZlau',
        white: 'Nakamura, Hi',
        black: 'Carlsen, M.',
        whiteRating: 2816,
        blackRating: 2839,
        year: 2025,
        result: '0-1',
        url: 'https://lichess.org/import/master/zEaZZlau/white',
        pgn: recordedMasterGamePgns().zEaZZlau,
      },
    });
  });

  it('should fail to return an unknown model game', async () => {
    const explorer = fakeExplorerClient();
    const app = positionsRouterWith({ modelGames: createModelGameFinder({ explorer, budget: settledOnlyBudget() }) });

    const response = await app.request('/model-games/Unknown1');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Model game not found' },
    });
  });

  it('should say a model game is unavailable when Lichess cannot be reached', async () => {
    const explorer = fakeExplorerClient({ unavailableMasterGames: ['zEaZZlau'] });
    const app = positionsRouterWith({ modelGames: createModelGameFinder({ explorer, budget: settledOnlyBudget() }) });

    const response = await app.request('/model-games/zEaZZlau');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 503,
      body: { error: 'Model game is unavailable' },
    });
  });

  it('should say a model game is unavailable when Lichess is slower than the network budget', async () => {
    const explorer = { ...fakeExplorerClient(), masterGamePgn: () => new Promise<never>(() => undefined) };
    const app = positionsRouterWith({ modelGames: createModelGameFinder({ explorer, budget: settledOnlyBudget() }) });

    const response = await app.request('/model-games/zEaZZlau');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 503,
      body: { error: 'Model game is unavailable' },
    });
  });

  it('should fail to return a model game with a malformed id', async () => {
    const app = positionsRouterWith({
      modelGames: createModelGameFinder({ explorer: fakeExplorerClient(), budget: settledOnlyBudget() }),
    });

    const response = await app.request('/model-games/not-an-id');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid game id' },
    });
  });

  it.each([
    ['report', `/report?repertoireId=${REPERTOIRE_ID}`],
    ['evaluation', '/evaluation?'],
    ['plans', '/plans?side=white'],
    ['model games', '/model-games?'],
  ])('should answer the %s of the starting position when no line is given', async (_, path) => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const explorer = fakeExplorerClient({
      lichess: { [START_EPD]: openGameBand() },
      masters: { [START_EPD]: openGameMasters() },
    });
    const evaluator = fakeEvaluator({ [START_EPD]: cloud(20) });
    await repertoires.insert(repertoire('white'));
    const app = positionsRouter({
      reporter: positionReporterWith(db, { repertoires, explorer, evaluator }),
      evaluations: createEvaluationFinder(evaluator),
      evaluationRecorder: createEvaluationRecorder(evaluator),
      plans: createPlanFinder({ explorer, budget: settledOnlyBudget() }),
      modelGames: createModelGameFinder({ explorer, budget: settledOnlyBudget() }),
    });

    const withoutLine = await app.request(path);
    const withEmptyLine = await app.request(`${path}&line=`);

    expect({ status: withoutLine.status, body: await withoutLine.json() }).toEqual({
      status: 200,
      body: await withEmptyLine.json(),
    });
  });

  it('should report the line end with an assessment at a winning position', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire('white'));
    const evaluation: Evaluation = { cp: 180, depth: 30, bestUci: 'd8e7' as Uci, source: 'cloud' };
    const reporter = positionReporterWith(db, {
      explorer: nxe5Explorer(),
      evaluator: fakeEvaluator({ [epd(NXE5)]: evaluation }),
    });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=${NXE5.join(',')}`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        ...emptyReport(NXE5, NXE5_SANS),
        evaluation,
        lineEnd: {
          ply: 5,
          evaluation,
          assessment: {
            material: 'You are up 1 point of material',
            mine: { strengths: [], weaknesses: [] },
            theirs: { strengths: [], weaknesses: [] },
          },
        },
      },
    });
  });

  it('should report where the line ended past the winning position', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire('white'));
    const evaluation: Evaluation = { cp: 180, depth: 30, bestUci: 'd8e7' as Uci, source: 'cloud' };
    const after = cloud(170);
    const reporter = positionReporterWith(db, {
      explorer: nxe5Explorer(),
      evaluator: fakeEvaluator({ [epd(NXE5)]: evaluation, [epd([...NXE5, 'd8e7'])]: after }),
    });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=${[...NXE5, 'd8e7'].join(',')}`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        ...emptyReport([...NXE5, 'd8e7'], [...NXE5_SANS, 'Qe7']),
        evaluation: after,
        lineEnd: { ply: 5, evaluation },
      },
    });
  });

  it('should report no line end below the winning threshold', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire('white'));
    const reporter = positionReporterWith(db, {
      explorer: nxe5Explorer(),
      evaluator: fakeEvaluator({ [epd(NXE5)]: cloud(120) }),
    });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=${NXE5.join(',')}`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { ...emptyReport(NXE5, NXE5_SANS), evaluation: cloud(120) },
    });
  });

  it('should report the line end at the initial position if it is winning', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire('white'));
    const reporter = positionReporterWith(db, {
      explorer: fakeExplorerClient({
        lichess: { [START_EPD]: emptyPosition() },
        masters: { [START_EPD]: emptyPosition() },
      }),
      evaluator: fakeEvaluator({ [START_EPD]: cloud(180) }),
    });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        ...emptyReport([], []),
        evaluation: cloud(180),
        lineEnd: {
          ply: 0,
          evaluation: cloud(180),
          assessment: {
            material: 'Material is level',
            mine: { strengths: [], weaknesses: [] },
            theirs: { strengths: [], weaknesses: [] },
          },
        },
      },
    });
  });

  it('should report the line end at a winning position evaluated by the network', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire('white'));
    const reporter = positionReporterWith(db, {
      explorer: nxe5Explorer(),
      evaluator: networkEvaluator(cloud(180)),
    });
    const app = positionsRouterWith({ reporter });

    const response = await app.request(`/report?repertoireId=${REPERTOIRE_ID}&line=${NXE5.join(',')}`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        ...emptyReport(NXE5, NXE5_SANS),
        evaluation: cloud(180),
        lineEnd: {
          ply: 5,
          evaluation: cloud(180),
          assessment: {
            material: 'You are up 1 point of material',
            mine: { strengths: [], weaknesses: [] },
            theirs: { strengths: [], weaknesses: [] },
          },
        },
      },
    });
  });
});

const NXE5 = ['e2e4', 'e7e5', 'g1f3', 'f7f6', 'f3e5'];
const NXE5_SANS = ['e4', 'e5', 'Nf3', 'f6', 'Nxe5'];

/** The positions router with the given services; every other route fails loudly if a test reaches it. */
function positionsRouterWith(services: Partial<PositionsRouterDeps>) {
  return positionsRouter({ ...otherServices(), ...services });
}

function otherServices(): PositionsRouterDeps {
  const notUnderTest = (): never => {
    throw new Error('Route not under test');
  };
  return {
    reporter: { report: notUnderTest },
    evaluations: { find: notUnderTest },
    evaluationRecorder: { record: notUnderTest },
    plans: { find: notUnderTest },
    modelGames: { list: notUnderTest, find: notUnderTest },
  };
}

/** Position reporter over `db` with the given ports; the ports a test neither seeds nor asserts start empty. */
function positionReporterWith(db: Database, ports: Partial<PositionReporterDeps>) {
  return createPositionReporter({
    repertoires: createSqliteRepertoireRepository(db),
    moves: createSqliteRepertoireMoveRepository(db),
    notes: createSqliteNoteRepository(db),
    settings: createSqliteSettingsRepository(db),
    explorer: fakeExplorerClient(),
    evaluator: fakeEvaluator(),
    openings: fakeOpeningBook(),
    budget: settledOnlyBudget(),
    ...ports,
  });
}

function repertoire(side: Side): Repertoire {
  return {
    id: REPERTOIRE_ID,
    name: RepertoireName.parse('White openings'),
    side,
    createdAt: '2026-11-30T10:00:00.000Z',
  };
}

function emptyReport(line: string[], sanLine: string[]) {
  const position = epd(line);
  return {
    epd: position,
    line,
    sanLine,
    sideToMove: line.length % 2 === 0 ? 'white' : 'black',
    myTurn: line.length % 2 === 0,
    results: { white: 0, draws: 0, black: 0 },
    masterResults: { white: 0, draws: 0, black: 0 },
    evaluationPending: false,
    savedMoves: [],
    candidates: [],
    pending: false,
  };
}

function savedMove(
  overrides: Omit<Partial<RepertoireMove>, 'uci' | 'san'> & { uci: string; san: string },
): RepertoireMove {
  return {
    id: RepertoireMoveId.parse('m-1'),
    repertoireId: REPERTOIRE_ID,
    epd: OPEN_GAME,
    epdAfter: OPEN_GAME,
    mine: true,
    source: 'manual',
    disabled: false,
    createdAt: '2026-11-30T10:00:00.000Z',
    ...overrides,
    uci: overrides.uci as Uci,
    san: overrides.san as San,
  };
}

function openGameBand(): ExplorerPosition {
  return {
    results: { white: 50_000, draws: 10_000, black: 42_000 },
    moves: [
      move('g1f3', 'Nf3', [30_000, 6_000, 24_000]),
      move('f1c4', 'Bc4', [18_000, 3_000, 16_000]),
      { ...move('f2f4', 'f4', [1_500, 100, 900]), openingName: "King's Gambit", eco: 'C30' },
      move('d2d4', 'd4', [1_200, 100, 700]),
      move('d1h5', 'Qh5', [200, 0, 300]),
    ],
    topGames: [],
  };
}

function openGameMasters(): ExplorerPosition {
  return {
    results: { white: 4_000, draws: 4_000, black: 2_000 },
    moves: [
      move('g1f3', 'Nf3', [3_600, 3_600, 1_800]),
      move('f1c4', 'Bc4', [200, 200, 100]),
      move('f2f4', 'f4', [150, 150, 100]),
      move('d2d4', 'd4', [50, 50, 0]),
    ],
    topGames: [],
  };
}

function move(uci: string, san: string, [white, draws, black]: [number, number, number]) {
  return { uci: uci as Uci, san: san as San, results: { white, draws, black } };
}

/** No games after 3.Nxe5 and 3…Qe7, neither in the band nor in the masters. */
function nxe5Explorer() {
  const empty = {
    [epd(NXE5)]: emptyPosition(),
    [epd([...NXE5, 'd8e7'])]: emptyPosition(),
  };
  return fakeExplorerClient({ lichess: empty, masters: empty });
}

function emptyPosition(): ExplorerPosition {
  return { results: { white: 0, draws: 0, black: 0 }, moves: [], topGames: [] };
}

/** Evaluator with nothing cached whose network evaluations never finish (in flight until the test ends). */
function slowEvaluator(): Evaluator {
  const inflight = new Set<string>();
  return {
    ...fakeEvaluator(),
    evaluate: (position, options) => {
      if (options?.cacheOnly) return Promise.resolve(undefined);
      inflight.add(position);
      return new Promise(() => undefined);
    },
    prefetch: () => undefined,
    isPending: (position) => inflight.has(position),
  };
}

/** Evaluator with nothing cached whose network evaluations answer `answer` at once. */
function networkEvaluator(answer: Evaluation): Evaluator {
  return {
    ...fakeEvaluator(),
    evaluate: (_position, options) => Promise.resolve(options?.cacheOnly ? undefined : answer),
  };
}

function cloud(cp: number): Evaluation {
  return { cp, depth: 30, source: 'cloud' };
}

function epd(line: string[]): Epd {
  return epdAfterLine(line as Uci[]) as Epd;
}

function jsonPost(body: unknown): RequestInit {
  return { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } };
}
