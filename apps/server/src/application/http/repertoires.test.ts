import { describe, expect, it } from 'vitest';
import { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { CoverageThreshold } from '@chessbook/domain/settings/coverage-threshold';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playLine, playUci } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { MoveSource } from '@chessbook/domain/repertoire/move-source';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import { cardMastery, type SrsCard } from '../../domain/practice/srs-card';
import { epdOf, recordedLichess } from '../../domain/repertoire/__fixtures__/explorer-fixtures';
import { createAutofiller } from '../../domain/services/autofiller';
import { createCoverageCalculator, type CoverageCalculatorDeps } from '../../domain/services/coverage-calculator';
import { createMoveEditor } from '../../domain/services/move-editor';
import { createRepertoireManager } from '../../domain/services/repertoire-manager';
import { createRepertoireOverviewer } from '../../domain/services/repertoire-overviewer';
import { createTreeBuilder } from '../../domain/services/tree-builder';
import { createTrimmer } from '../../domain/services/trimmer';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import {
  createInMemoryRemovedMoveStash,
  REMOVED_MOVE_TTL_MS,
} from '../../infrastructure/repositories/in-memory-removed-move-stash';
import { createSqliteCoverageCacheRepository } from '../../infrastructure/repositories/sqlite-coverage-cache-repository';
import { createSqliteNoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteReviewLogRepository } from '../../infrastructure/repositories/sqlite-review-log-repository';
import { createSqliteSettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import { createSqliteSrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';
import { fixedClock } from '../../infrastructure/shared/clock';
import type { Database } from '../../infrastructure/shared/database';
import { sequentialIds } from '../../infrastructure/shared/id-generator';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { fakeEvaluator } from '../../infrastructure/testing/fake-evaluator';
import { fakeExplorerClient } from '../../infrastructure/testing/fake-explorer-client';
import { fakeOpeningBook } from '../../infrastructure/testing/fake-opening-book';
import { openDatabaseUnmigrated } from '../../infrastructure/testing/unmigrated-database';
import { repertoiresRouter, type RepertoiresRouterDeps } from './repertoires';

const NOW = '2026-11-30T12:00:00.000Z';
const ONBOARDING_LINE = 'e2e4,e7e5,g1f3,b8c6,f1c4,f8c5,d2d3';
const BAND = { ratings: [1400, 1600], speeds: ['blitz', 'rapid'], key: '1400,1600|blitz,rapid' };
const MOST_EFFECTIVE = { effectiveness: 6, soundness: 0, learnability: 0 };
const TOO_LONG_ID = 'x'.repeat(65);

describe('repertoire routes', () => {
  it('should list repertoire summaries', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    await repertoires.insert(black);
    await moves.insert(lineMoves(white, ONBOARDING_LINE));
    const explorer = fakeExplorerClient({ lichess: recordedLichess() });
    const overviewer = createRepertoireOverviewer({
      repertoires,
      cards: createSqliteSrsCardRepository(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      openings: fakeOpeningBook(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { overviewer });

    const response = await app.request('/');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [
        {
          id: 'white-1',
          name: 'White openings',
          side: 'white',
          coverage: ONBOARDING_COVERAGE,
          mastery: 0,
          savedCount: 4,
          dueCount: 4,
        },
        {
          id: 'black-1',
          name: 'Black openings',
          side: 'black',
          coverage: EMPTY_BLACK_COVERAGE,
          mastery: 0,
          savedCount: 0,
          dueCount: 0,
        },
      ],
    });
  });

  it('should reuse the memoised coverage while the repertoire is unchanged', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    await coverageCalculator(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }) }).analyse(white);
    const explorer = fakeExplorerClient();
    const overviewer = createRepertoireOverviewer({
      repertoires,
      cards: createSqliteSrsCardRepository(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      openings: fakeOpeningBook(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { overviewer });

    const response = await app.request('/');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [
        {
          id: 'white-1',
          name: 'White openings',
          side: 'white',
          coverage: ONBOARDING_COVERAGE,
          mastery: 0,
          savedCount: 4,
          dueCount: 4,
        },
      ],
    });
  });

  it('should create a repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const manager = createRepertoireManager({ repertoires, ids: sequentialIds(), clock: fixedClock(NOW) });
    const app = repertoiresRouterWith(db, { manager });

    const response = await app.request('/', json('POST', { name: 'Gambits', side: 'white' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 201,
      body: { id: 'id-1', name: 'Gambits', side: 'white' },
    });
    expect(await repertoires.list()).toEqual([{ id: 'id-1', name: 'Gambits', side: 'white', createdAt: NOW }]);
  });

  it('should update name and coverage threshold', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    const manager = createRepertoireManager({ repertoires, ids: sequentialIds(), clock: fixedClock(NOW) });
    const app = repertoiresRouterWith(db, { manager });

    const response = await app.request('/white-1', json('PATCH', { name: 'Main', coverageThreshold: 0.005 }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { id: white.id, name: 'Main', side: 'white', coverageThreshold: 0.005 },
    });
    expect(await repertoires.list()).toEqual([{ ...white, name: 'Main', coverageThreshold: 0.005 }]);
  });

  it('should reset the coverage threshold to the global setting', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.005) });
    const manager = createRepertoireManager({ repertoires, ids: sequentialIds(), clock: fixedClock(NOW) });
    const app = repertoiresRouterWith(db, { manager });

    const response = await app.request('/white-1', json('PATCH', { coverageThreshold: null }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { id: white.id, name: white.name, side: 'white' },
    });
    expect(await repertoires.list()).toEqual([white]);
  });

  it('should delete a repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    await repertoires.insert(black);
    const manager = createRepertoireManager({ repertoires, ids: sequentialIds(), clock: fixedClock(NOW) });
    const app = repertoiresRouterWith(db, { manager });

    const response = await app.request('/white-1', { method: 'DELETE' });

    expect({ status: response.status, body: await response.text() }).toEqual({ status: 204, body: '' });
    expect(await repertoires.list()).toEqual([black]);
  });

  it.each([
    ['update', '/nope', json('PATCH', { name: 'Main' })],
    ['delete', '/nope', { method: 'DELETE' }],
    ['give the overview of', '/nope/overview', { method: 'GET' }],
    ['add a line to', '/nope/moves', json('POST', { line: ['e2e4'] })],
    ['remove a move of', '/nope/moves', json('DELETE', { epd: epdOf(''), uci: 'e2e4' })],
    ['restore a move of', '/nope/moves/restore', json('POST', { token: 'undo-1' })],
    ['disable a move of', '/nope/moves', json('PATCH', { epd: epdOf(''), uci: 'e2e4', disabled: true })],
    ['save a note in', '/nope/notes', json('PUT', { epd: epdOf(''), uci: 'e2e4', text: 'x' })],
    ['list the gaps of', '/nope/gaps', { method: 'GET' }],
    ['autofill', '/nope/autofill', json('POST', { weights: { effectiveness: 2, soundness: 2, learnability: 2 } })],
    ['remove autofilled moves of', '/nope/autofill', { method: 'DELETE' }],
    ['trim', '/nope/trim', json('POST', { dryRun: true })],
    ['build the tree of', '/nope/tree', { method: 'GET' }],
  ])('should fail to %s an unknown repertoire', async (_, path, init) => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const explorer = fakeExplorerClient();
    const evaluator = fakeEvaluator();
    const clock = fixedClock(NOW);
    const coverage = coverageCalculator(db, { explorer });
    const app = repertoiresRouter({
      manager: createRepertoireManager({ repertoires, ids: sequentialIds(), clock }),
      overviewer: createRepertoireOverviewer({
        repertoires,
        cards,
        coverage,
        explorer,
        evaluator,
        openings: fakeOpeningBook(),
        clock,
      }),
      moveEditor: createMoveEditor({
        repertoires,
        moves,
        notes: createSqliteNoteRepository(db),
        transactor: createSqliteTransactor(db),
        stash: createInMemoryRemovedMoveStash({ clock }),
        undoTokens: sequentialIds('undo'),
        ids: sequentialIds(),
        clock,
      }),
      coverage,
      autofiller: createAutofiller({
        repertoires,
        moves,
        transactor: createSqliteTransactor(db),
        coverage,
        explorer,
        evaluator,
        ids: sequentialIds(),
        clock,
      }),
      trimmer: createTrimmer({ repertoires, transactor: createSqliteTransactor(db), coverage }),
      treeBuilder: createTreeBuilder({ repertoires, cards, coverage, clock }),
    });

    const response = await app.request(path, init);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Repertoire nope not found' },
    });
  });

  it.each([
    [
      'create with an invalid side',
      '/',
      json('POST', { name: 'Gambits', side: 'green' }),
      'Invalid option: expected one of "white"|"black"',
    ],
    [
      'update with an invalid threshold',
      '/white-1',
      json('PATCH', { coverageThreshold: 2 }),
      'Too big: expected number to be <=0.1',
    ],
    [
      'delete with an invalid id',
      `/${TOO_LONG_ID}`,
      { method: 'DELETE' },
      'Too big: expected string to have <=64 characters',
    ],
    [
      'give the overview with an invalid id',
      `/${TOO_LONG_ID}/overview`,
      { method: 'GET' },
      'Too big: expected string to have <=64 characters',
    ],
    ['add a line with an invalid move', '/white-1/moves', json('POST', { line: ['castle'] }), 'Invalid UCI move'],
    [
      'remove a move with an invalid move',
      '/white-1/moves',
      json('DELETE', { epd: epdOf(''), uci: 'castle' }),
      'Invalid UCI move',
    ],
    [
      'restore a move without a token',
      '/white-1/moves/restore',
      json('POST', { token: '' }),
      'Too small: expected string to have >=1 characters',
    ],
    [
      'disable a move without a flag',
      '/white-1/moves',
      json('PATCH', { epd: epdOf(''), uci: 'e2e4', disabled: 'yes' }),
      'Invalid input: expected boolean, received string',
    ],
    [
      'save a note too long',
      '/white-1/notes',
      json('PUT', { epd: epdOf(''), uci: 'e2e4', text: 'x'.repeat(4001) }),
      'Too big: expected string to have <=4000 characters',
    ],
    [
      'list the gaps with an invalid limit',
      '/white-1/gaps?limit=0',
      { method: 'GET' },
      'Too small: expected number to be >=1',
    ],
    [
      'autofill with weights not adding up to 6',
      '/white-1/autofill',
      json('POST', { weights: { effectiveness: 3, soundness: 3, learnability: 3 } }),
      'Assign exactly 6 points',
    ],
    [
      'remove autofilled moves with an invalid id',
      `/${TOO_LONG_ID}/autofill`,
      { method: 'DELETE' },
      'Too big: expected string to have <=64 characters',
    ],
    [
      'trim without a dry run flag',
      '/white-1/trim',
      json('POST', {}),
      'Invalid input: expected boolean, received undefined',
    ],
    [
      'build the tree with an invalid id',
      `/${TOO_LONG_ID}/tree`,
      { method: 'GET' },
      'Too big: expected string to have <=64 characters',
    ],
  ])('should fail to %s', async (_, path, init, issue) => {
    const db = await openDatabaseUnmigrated();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const explorer = fakeExplorerClient();
    const evaluator = fakeEvaluator();
    const clock = fixedClock(NOW);
    const coverage = coverageCalculator(db, { explorer });
    const app = repertoiresRouter({
      manager: createRepertoireManager({ repertoires, ids: sequentialIds(), clock }),
      overviewer: createRepertoireOverviewer({
        repertoires,
        cards,
        coverage,
        explorer,
        evaluator,
        openings: fakeOpeningBook(),
        clock,
      }),
      moveEditor: createMoveEditor({
        repertoires,
        moves,
        notes: createSqliteNoteRepository(db),
        transactor: createSqliteTransactor(db),
        stash: createInMemoryRemovedMoveStash({ clock }),
        undoTokens: sequentialIds('undo'),
        ids: sequentialIds(),
        clock,
      }),
      coverage,
      autofiller: createAutofiller({
        repertoires,
        moves,
        transactor: createSqliteTransactor(db),
        coverage,
        explorer,
        evaluator,
        ids: sequentialIds(),
        clock,
      }),
      trimmer: createTrimmer({ repertoires, transactor: createSqliteTransactor(db), coverage }),
      treeBuilder: createTreeBuilder({ repertoires, cards, coverage, clock }),
    });

    const response = await app.request(path, init);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: `Invalid request: ${issue}` },
    });
  });

  it('should give the overview of the onboarding line', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const explorer = fakeExplorerClient({ lichess: recordedLichess() });
    const evaluator = fakeEvaluator();
    const openings = fakeOpeningBook({ [epdOf('e2e4,c7c5')]: { eco: 'B20', name: 'Sicilian Defense' } });
    const overviewer = createRepertoireOverviewer({
      repertoires,
      cards: createSqliteSrsCardRepository(db),
      coverage: coverageCalculator(db, { explorer, openings }),
      explorer,
      evaluator,
      openings,
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { overviewer });

    const response = await app.request('/white-1/overview');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        id: 'white-1',
        name: 'White openings',
        side: 'white',
        threshold: 1 / 150,
        coverage: ONBOARDING_COVERAGE,
        mastery: 0,
        savedCount: 4,
        autofilledCount: 0,
        dueCount: 4,
        biggestGap: {
          epd: epdOf('e2e4,c7c5'),
          line: ['e2e4', 'c7c5'],
          sanLine: ['e4', 'c5'],
          incidence: C5_INCIDENCE,
          openingName: 'Sicilian Defense',
        },
        stats: { effectiveness: 51, soundness: 0, learnability: 32, total: 83 },
        updating: true /* masters and evals were prefetched but are not seeded */,
      },
    });
    const ownPositions = ['', 'e2e4,e7e5', 'e2e4,e7e5,g1f3,b8c6', 'e2e4,e7e5,g1f3,b8c6,f1c4,f8c5'].map(epdOf);
    expect({ explorer: explorer.prefetched, evaluator: evaluator.prefetched }).toEqual({
      explorer: ownPositions.flatMap((epd, index) => [
        ...(index === 0 ? [] : [{ source: 'lichess', epd, band: BAND }]),
        { source: 'masters', epd },
      ]),
      evaluator: ownPositions.flatMap((epd, index) => [
        epd,
        epdOf(
          ONBOARDING_LINE.split(',')
            .slice(0, index * 2 + 1)
            .join(','),
        ),
      ]),
    });
  });

  it('should give the own threshold of a repertoire even when it equals the global setting', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(1 / 150) });
    const explorer = fakeExplorerClient();
    const overviewer = createRepertoireOverviewer({
      repertoires,
      cards: createSqliteSrsCardRepository(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      openings: fakeOpeningBook(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { overviewer });

    const response = await app.request('/white-1/overview');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        id: 'white-1',
        name: 'White openings',
        side: 'white',
        threshold: 1 / 150,
        ownThreshold: 1 / 150,
        coverage: 0,
        mastery: 0,
        savedCount: 0,
        autofilledCount: 0,
        dueCount: 0,
        biggestGap: { epd: epdOf(''), line: [], sanLine: [], incidence: 1 },
        updating: false,
      },
    });
  });

  it('should report updating and prefetch positions missing from the explorer cache', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient();
    const overviewer = createRepertoireOverviewer({
      repertoires,
      cards: createSqliteSrsCardRepository(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      openings: fakeOpeningBook(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { overviewer });

    const response = await app.request('/white-1/overview');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        id: 'white-1',
        name: 'White openings',
        side: 'white',
        threshold: 1 / 150,
        mastery: 0,
        savedCount: 1,
        autofilledCount: 0,
        dueCount: 1,
        updating: true,
      },
    });
    expect(explorer.prefetched).toEqual([
      { source: 'lichess', epd: epdOf('e2e4'), band: BAND },
      { source: 'lichess', epd: epdOf(''), band: BAND },
      { source: 'masters', epd: epdOf('') },
    ]);
  });

  it('should weight mastery by incidence and count due moves', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    await repertoires.insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const e4Card = reviewedCard('white-1-0', '2026-12-05T12:00:00.000Z');
    const nf3Card = reviewedCard('white-1-2', '2026-11-29T12:00:00.000Z');
    await cards.save(e4Card);
    await cards.save(nf3Card);
    const explorer = fakeExplorerClient({ lichess: recordedLichess() });
    const overviewer = createRepertoireOverviewer({
      repertoires,
      cards,
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      openings: fakeOpeningBook(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { overviewer });

    const response = await app.request('/white-1/overview');

    const [e4, nf3, bc4, d3] = [1, E5_INCIDENCE, E5_INCIDENCE * NC6_SHARE, E5_INCIDENCE * NC6_SHARE * BC5_SHARE];
    const e4Recall = cardMastery(e4Card, new Date(NOW));
    const nf3Recall = cardMastery(nf3Card, new Date(NOW));
    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        id: 'white-1',
        name: 'White openings',
        side: 'white',
        threshold: 1 / 150,
        coverage: ONBOARDING_COVERAGE,
        mastery: (e4 * e4Recall + nf3 * nf3Recall) / (e4 + nf3 + bc4 + d3),
        savedCount: 4,
        autofilledCount: 0,
        dueCount: 3,
        nextDueAt: '2026-12-05T12:00:00.000Z',
        biggestGap: { epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], sanLine: ['e4', 'c5'], incidence: C5_INCIDENCE },
        stats: { effectiveness: 51, soundness: 0, learnability: 32, total: 83 },
        updating: true,
      },
    });
  });

  it('should add a line', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    await moves.insert(lineMoves(white, 'e2e4,e7e5'));
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e7e5', 'g1f3'] }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 1, removed: 0 },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...lineMoves(white, 'e2e4,e7e5'),
      { ...lineMoves(white, 'e2e4,e7e5,g1f3')[2], id: 'id-1', createdAt: NOW },
    ]);
  });

  it('should add two overlapping lines at once without duplicating their shared moves', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const responses = await Promise.all([
      app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e7e5', 'g1f3'] })),
      app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e7e5', 'f1c4'] })),
    ]);

    expect(await Promise.all(responses.map(async (r) => ({ status: r.status, body: await r.json() })))).toEqual([
      { status: 200, body: { added: 3, removed: 0 } },
      { status: 200, body: { added: 1, removed: 0 } },
    ]);
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...lineMoves(white, 'e2e4,e7e5,g1f3').map((move, index) => ({ ...move, id: `id-${index + 1}`, createdAt: NOW })),
      { ...lineMoves(white, 'e2e4,e7e5,f1c4')[2], id: 'id-4', createdAt: NOW },
    ]);
  });

  it('should add an alternative own move', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(black);
    await moves.insert(lineMoves(black, 'e2e4,e7e5'));
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/black-1/moves', json('POST', { line: ['e2e4', 'c7c5'] }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 1, removed: 0 },
    });
    expect(await moves.listByRepertoire(black.id)).toEqual([
      ...lineMoves(black, 'e2e4,e7e5'),
      { ...lineMoves(black, 'e2e4,c7c5')[1], id: 'id-1', createdAt: NOW },
    ]);
  });

  it('should fail to add an illegal line', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e2e4'] }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Illegal line e2e4 e2e4' },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([]);
  });

  it('should remove a move with the moves it made unreachable', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const stored = [...lineMoves(white, 'e2e4,e7e5,g1f3,b8c6'), ...lineMoves(white, 'e2e4,c7c5,g1f3', 'b').slice(1)];
    await moves.insert(stored);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves', json('DELETE', { epd: epdOf('e2e4,e7e5'), uci: 'g1f3' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 2 },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([stored[0], stored[1], ...stored.slice(4)]);
  });

  it('should delete the notes of removed moves', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(white);
    const [e4] = lineMoves(white, 'e2e4,e7e5,g1f3');
    await moves.insert(lineMoves(white, 'e2e4,e7e5,g1f3'));
    const kept = { repertoireId: white.id, epd: epdOf(''), uci: 'e2e4' as Uci, text: NoteText.parse('Best by test') };
    await notes.save(kept);
    await notes.save({
      repertoireId: white.id,
      epd: epdOf('e2e4,e7e5'),
      uci: 'g1f3' as Uci,
      text: NoteText.parse('Develop'),
    });
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes,
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves', json('DELETE', { epd: epdOf('e2e4'), uci: 'e7e5' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 2 },
    });
    expect({ moves: await moves.listByRepertoire(white.id), notes: await notes.listByRepertoire(white.id) }).toEqual({
      moves: [e4],
      notes: [kept],
    });
  });

  it('should remove a single move keeping its card, reviews and note for undo', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const reviews = createSqliteReviewLogRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(white);
    const [e4, e5, nf3] = lineMoves(white, 'e2e4,e7e5,g1f3', 'w', 'autofill');
    const disabled = { ...nf3!, disabled: true };
    await moves.insert([e4!, e5!, disabled]);
    await cards.save(reviewedCard(disabled.id, NOW));
    const review = reviewOf(disabled);
    await reviews.insert(review);
    const note = { repertoireId: white.id, epd: disabled.epd, uci: disabled.uci, text: NoteText.parse('Develop') };
    await notes.save(note);
    const stash = createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) });
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes,
      transactor: createSqliteTransactor(db),
      stash,
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves', json('DELETE', { epd: disabled.epd, uci: disabled.uci }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 1, undoToken: 'undo-1' },
    });
    expect({
      moves: await moves.listByRepertoire(white.id),
      card: await cards.findByMoveId(disabled.id),
      reviews: await reviews.listByMove(disabled.id),
      notes: await notes.listByRepertoire(white.id),
      stashed: stash.take('undo-1'),
    }).toEqual({
      moves: [e4, e5],
      card: undefined,
      reviews: [],
      notes: [],
      stashed: { move: disabled, card: reviewedCard(disabled.id, NOW), reviews: [review], note },
    });
  });

  it('should restore a removed move exactly with its card, reviews and note', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const reviews = createSqliteReviewLogRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(white);
    const [e4, e5, nf3] = lineMoves(white, 'e2e4,e7e5,g1f3', 'w', 'autofill');
    const disabled = { ...nf3!, disabled: true };
    await moves.insert([e4!, e5!]);
    const review = reviewOf(disabled);
    const note = { repertoireId: white.id, epd: disabled.epd, uci: disabled.uci, text: NoteText.parse('Develop') };
    const stash = createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) });
    stash.put('undo-1', { move: disabled, card: reviewedCard(disabled.id, NOW), reviews: [review], note });
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes,
      transactor: createSqliteTransactor(db),
      stash,
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 1, removed: 0 },
    });
    expect({
      moves: await moves.listByRepertoire(white.id),
      card: await cards.findByMoveId(disabled.id),
      reviews: await reviews.listByMove(disabled.id),
      notes: await notes.listByRepertoire(white.id),
    }).toEqual({
      moves: [e4, e5, disabled],
      card: reviewedCard(disabled.id, NOW),
      reviews: [review],
      notes: [note],
    });
  });

  it('should fail to restore a removed move twice', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const [e4, e5] = lineMoves(white, 'e2e4,e7e5');
    await moves.insert([e4!]);
    const stash = createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) });
    stash.put('undo-1', { move: e5!, reviews: [] });
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash,
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const first = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));
    const second = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));

    expect([
      { status: first.status, body: await first.json() },
      { status: second.status, body: await second.json() },
    ]).toEqual([
      { status: 200, body: { added: 1, removed: 0 } },
      { status: 409, body: { error: 'Nothing to undo: the removal expired' } },
    ]);
    expect(await moves.listByRepertoire(white.id)).toEqual([e4, e5]);
  });

  it('should fail to restore a removed move that was saved again', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const [e4, e5] = lineMoves(white, 'e2e4,e7e5', 'w', 'autofill');
    const savedAgain = { ...e5!, id: RepertoireMoveId.parse('id-1'), source: 'manual' as const, createdAt: NOW };
    await moves.insert([e4!, savedAgain]);
    const stash = createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) });
    stash.put('undo-1', { move: e5!, reviews: [] });
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash,
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 409,
      body: { error: 'Cannot undo: the line changed since the move was removed' },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([e4, savedAgain]);
  });

  it('should fail to restore a removed move after it expired', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const [e4, e5] = lineMoves(white, 'e2e4,e7e5');
    await moves.insert([e4!]);
    const clock = fixedClock(NOW);
    const stash = createInMemoryRemovedMoveStash({ clock });
    stash.put('undo-1', { move: e5!, reviews: [] });
    clock.advance(REMOVED_MOVE_TTL_MS);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash,
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock,
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 409,
      body: { error: 'Nothing to undo: the removal expired' },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([e4]);
  });

  it('should fail to remove a move not in the repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/moves', json('DELETE', { epd: epdOf(''), uci: 'e2e4' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Move e2e4 not in repertoire' },
    });
  });

  it('should disable a move', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const [e4] = lineMoves(white, 'e2e4');
    await moves.insert([e4!]);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request(
      '/white-1/moves',
      json('PATCH', { epd: epdOf(''), uci: 'e2e4', disabled: true }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        epd: e4!.epd,
        uci: e4!.uci,
        san: e4!.san,
        epdAfter: e4!.epdAfter,
        mine: true,
        source: e4!.source,
        disabled: true,
      },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([{ ...e4, disabled: true }]);
  });

  it('should find a move by a position written with reordered castling rights', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const [e4] = lineMoves(white, 'e2e4');
    await moves.insert([e4!]);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request(
      '/white-1/moves',
      json('PATCH', { epd: epdOf('').replace('KQkq', 'qkQK'), uci: 'e2e4', disabled: true }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        epd: e4!.epd,
        uci: e4!.uci,
        san: e4!.san,
        epdAfter: e4!.epdAfter,
        mine: true,
        source: e4!.source,
        disabled: true,
      },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([{ ...e4, disabled: true }]);
  });

  it('should fail to disable a move not in the repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request(
      '/white-1/moves',
      json('PATCH', { epd: epdOf(''), uci: 'e2e4', disabled: true }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Move e2e4 not in repertoire' },
    });
  });

  it('should save a note', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(white);
    await moves.insert(lineMoves(white, 'e2e4,e7e5'));
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes,
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request(
      '/white-1/notes',
      json('PUT', { epd: epdOf(''), uci: 'e2e4', text: 'Best by test' }),
    );

    expect({ status: response.status, body: await response.text() }).toEqual({ status: 204, body: '' });
    expect(await notes.listByRepertoire(white.id)).toEqual([
      { repertoireId: 'white-1', epd: epdOf(''), uci: 'e2e4', text: 'Best by test' },
    ]);
  });

  it('should delete a note saved empty', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(white);
    await moves.insert(lineMoves(white, 'e2e4,e7e5'));
    await notes.save({ repertoireId: white.id, epd: epdOf(''), uci: 'e2e4' as Uci, text: NoteText.parse('Best') });
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes,
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/notes', json('PUT', { epd: epdOf(''), uci: 'e2e4', text: '' }));

    expect({ status: response.status, body: await response.text() }).toEqual({ status: 204, body: '' });
    expect(await notes.listByRepertoire(white.id)).toEqual([]);
  });

  it('should save a note on a position written with a useless en passant square', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(white);
    await moves.insert(lineMoves(white, 'e2e4,e7e5'));
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes,
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request(
      '/white-1/notes',
      json('PUT', { epd: epdOf('e2e4').replace(/ -$/, ' e3'), uci: 'e7e5', text: 'Symmetric' }),
    );

    expect({ status: response.status, body: await response.text() }).toEqual({ status: 204, body: '' });
    expect(await notes.listByRepertoire(white.id)).toEqual([
      { repertoireId: 'white-1', epd: epdOf('e2e4'), uci: 'e7e5', text: 'Symmetric' },
    ]);
  });

  it('should fail to save a note on a move not in the repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(white);
    const moveEditor = createMoveEditor({
      repertoires,
      moves,
      notes,
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock: fixedClock(NOW) }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { moveEditor });

    const response = await app.request('/white-1/notes', json('PUT', { epd: epdOf(''), uci: 'd2d4', text: 'x' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Move d2d4 not in repertoire' },
    });
    expect(await notes.listByRepertoire(white.id)).toEqual([]);
  });

  it('should list the biggest gaps', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    await moves.insert(lineMoves(white, ONBOARDING_LINE));
    const coverage = createCoverageCalculator({
      repertoires,
      moves,
      settings: createSqliteSettingsRepository(db),
      cache: createSqliteCoverageCacheRepository(db),
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      openings: fakeOpeningBook({ [epdOf('e2e4,c7c5')]: { eco: 'B20', name: 'Sicilian Defense' } }),
      evaluator: fakeEvaluator(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { coverage });

    const response = await app.request('/white-1/gaps?limit=2');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [
        {
          epd: epdOf('e2e4,c7c5'),
          line: ['e2e4', 'c7c5'],
          sanLine: ['e4', 'c5'],
          incidence: C5_INCIDENCE,
          openingName: 'Sicilian Defense',
        },
        { epd: epdOf('e2e4,e7e6'), line: ['e2e4', 'e7e6'], sanLine: ['e4', 'e6'], incidence: E6_INCIDENCE },
      ],
    });
  });

  it('should not list a gap whose position is winning', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      evaluator: fakeEvaluator({ [epdOf('e2e4,c7c5')]: cp(200) }),
    });
    const app = repertoiresRouterWith(db, { coverage });

    const first = await app.request('/white-1/gaps?limit=1');
    const all = await app.request('/white-1/gaps?limit=100');

    expect({ status: first.status, body: await first.json() }).toEqual({
      status: 200,
      body: [{ epd: epdOf('e2e4,e7e6'), line: ['e2e4', 'e7e6'], sanLine: ['e4', 'e6'], incidence: E6_INCIDENCE }],
    });
    expect(await all.json()).not.toContainEqual(expect.objectContaining({ epd: epdOf('e2e4,c7c5') }));
  });

  it('should list a winning gap below the winning threshold setting', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    await createSqliteSettingsRepository(db).save({ ...DEFAULT_SETTINGS, winningThreshold: 2.5 });
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      evaluator: fakeEvaluator({ [epdOf('e2e4,c7c5')]: cp(200) }),
    });
    const app = repertoiresRouterWith(db, { coverage });

    const response = await app.request('/white-1/gaps?limit=1');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [{ epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], sanLine: ['e4', 'c5'], incidence: C5_INCIDENCE }],
    });
  });

  it('should list a gap whose position is winning for the opponent', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      evaluator: fakeEvaluator({ [epdOf('e2e4,c7c5')]: cp(-200) }),
    });
    const app = repertoiresRouterWith(db, { coverage });

    const response = await app.request('/white-1/gaps?limit=1');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [{ epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], sanLine: ['e4', 'c5'], incidence: C5_INCIDENCE }],
    });
  });

  it('should queue the evaluation of a gap without one', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const evaluator = fakeEvaluator();
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      evaluator,
    });
    const app = repertoiresRouterWith(db, { coverage });

    const response = await app.request('/white-1/gaps?limit=1');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [{ epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], sanLine: ['e4', 'c5'], incidence: C5_INCIDENCE }],
    });
    expect(evaluator.prefetched).toContain(epdOf('e2e4,c7c5'));
  });

  it("should recompute the memoised gaps once a gap's evaluation arrives", async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const evaluator = fakeEvaluator();
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      evaluator,
    });
    const app = repertoiresRouterWith(db, { coverage });

    const before = await app.request('/white-1/gaps?limit=1');
    await evaluator.save(epdOf('e2e4,c7c5'), cp(200));
    const after = await app.request('/white-1/gaps?limit=1');

    expect({ before: await before.json(), after: await after.json() }).toEqual({
      before: [{ epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], sanLine: ['e4', 'c5'], incidence: C5_INCIDENCE }],
      after: [{ epd: epdOf('e2e4,e7e6'), line: ['e2e4', 'e7e6'], sanLine: ['e4', 'e6'], incidence: E6_INCIDENCE }],
    });
  });

  it("should recompute the memoised gaps once a gap's evaluation is replaced by a winning one", async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const evaluator = fakeEvaluator();
    await evaluator.save(epdOf('e2e4,c7c5'), cp(50));
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      evaluator,
    });
    const app = repertoiresRouterWith(db, { coverage });

    const before = await app.request('/white-1/gaps?limit=1');
    await evaluator.save(epdOf('e2e4,c7c5'), cp(200));
    const after = await app.request('/white-1/gaps?limit=1');

    expect({ before: await before.json(), after: await after.json() }).toEqual({
      before: [{ epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], sanLine: ['e4', 'c5'], incidence: C5_INCIDENCE }],
      after: [{ epd: epdOf('e2e4,e7e6'), line: ['e2e4', 'e7e6'], sanLine: ['e4', 'e6'], incidence: E6_INCIDENCE }],
    });
  });

  it('should list a line end as a gap again once its evaluation drops below the winning threshold', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const evaluator = fakeEvaluator();
    await evaluator.save(epdOf('e2e4,c7c5'), cp(200));
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      evaluator,
    });
    const app = repertoiresRouterWith(db, { coverage });

    const before = await app.request('/white-1/gaps?limit=1');
    await evaluator.save(epdOf('e2e4,c7c5'), cp(50));
    const after = await app.request('/white-1/gaps?limit=1');

    expect({ before: await before.json(), after: await after.json() }).toEqual({
      before: [{ epd: epdOf('e2e4,e7e6'), line: ['e2e4', 'e7e6'], sanLine: ['e4', 'e6'], incidence: E6_INCIDENCE }],
      after: [{ epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], sanLine: ['e4', 'c5'], incidence: C5_INCIDENCE }],
    });
  });

  it('should reuse the memoised gaps while the stored evaluations end the same lines', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const evaluator = fakeEvaluator({ [epdOf('e2e4,c7c5')]: cp(200), [epdOf('e2e4,e7e6')]: cp(30) });
    await coverageCalculator(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }), evaluator }).analyse(
      white,
    );
    const coverage = coverageCalculator(db, { explorer: fakeExplorerClient(), evaluator });
    const app = repertoiresRouterWith(db, { coverage });

    const response = await app.request('/white-1/gaps?limit=1');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [{ epd: epdOf('e2e4,e7e6'), line: ['e2e4', 'e7e6'], sanLine: ['e4', 'e6'], incidence: E6_INCIDENCE }],
    });
  });

  it('should not list a winning gap reached by the last explorer lookup', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4'));
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: autofillPositions() }),
      evaluator: fakeEvaluator({ [epdOf('e2e4,c7c5')]: cp(200) }),
    });
    const app = repertoiresRouterWith(db, { coverage });

    const response = await app.request('/white-1/gaps?limit=100');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [{ epd: epdOf('e2e4,e7e5'), line: ['e2e4', 'e7e5'], sanLine: ['e4', 'e5'], incidence: 0.6 }],
    });
  });

  it('should list the gaps from stored evaluations only', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const evaluator = networkEvaluator({}, cp(200));
    const coverage = coverageCalculator(db, {
      explorer: fakeExplorerClient({ lichess: recordedLichess() }),
      evaluator,
    });
    const app = repertoiresRouterWith(db, { coverage });

    const first = await app.request('/white-1/gaps?limit=1');
    const memoised = await app.request('/white-1/gaps?limit=1');

    const c5Gap = { epd: epdOf('e2e4,c7c5'), line: ['e2e4', 'c7c5'], sanLine: ['e4', 'c5'], incidence: C5_INCIDENCE };
    expect({ first: await first.json(), memoised: await memoised.json() }).toEqual({
      first: [c5Gap],
      memoised: [c5Gap],
    });
    expect(evaluator.networkRequests).toEqual([]);
  });

  it('should queue no evaluation if every walked position has one', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const evaluator = fakeEvaluator({ [epdOf('')]: cp(20) });
    const coverage = coverageCalculator(db, { evaluator });
    const app = repertoiresRouterWith(db, { coverage });

    const first = await app.request('/white-1/gaps?limit=1');
    const memoised = await app.request('/white-1/gaps?limit=1');

    const startGap = { epd: epdOf(''), line: [], sanLine: [], incidence: 1 };
    expect({ first: await first.json(), memoised: await memoised.json() }).toEqual({
      first: [startGap],
      memoised: [startGap],
    });
    expect(evaluator.prefetched).toEqual([]);
  });

  it('should not report updating if the memoised analysis is reused', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    await coverageCalculator(db).analyse(white);
    const explorer = fakeExplorerClient();
    const overviewer = createRepertoireOverviewer({
      repertoires,
      cards: createSqliteSrsCardRepository(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      openings: fakeOpeningBook(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { overviewer });

    const response = await app.request('/white-1/overview');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        id: 'white-1',
        name: 'White openings',
        side: 'white',
        threshold: 1 / 150,
        coverage: 0,
        mastery: 0,
        savedCount: 0,
        autofilledCount: 0,
        dueCount: 0,
        biggestGap: { epd: epdOf(''), line: [], sanLine: [], incidence: 1 },
        updating: false,
      },
    });
  });

  it('should build the tree expanding transpositions once', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    await createSqliteRepertoireMoveRepository(db).insert([
      ...lineMoves(white, 'g1f3,g8f6,c2c4,e7e6'),
      ...lineMoves(white, 'c2c4,g8f6,g1f3', 'b'),
    ]);
    const treeBuilder = createTreeBuilder({
      repertoires,
      cards: createSqliteSrsCardRepository(db),
      coverage: coverageCalculator(db),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { treeBuilder });

    const response = await app.request('/white-1/tree');

    const node = (line: string, children: unknown[] = [], extra: object = {}) => {
      const played = playLine(line.split(',') as Line)!.at(-1)!;
      const mine = played.side === 'white';
      return {
        uci: played.uci,
        san: played.san,
        epdAfter: played.epdAfter,
        mine,
        disabled: false,
        due: mine,
        gap: false,
        children,
        ...(mine ? { mastery: 0 } : {}),
        ...extra,
      };
    };
    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: [node('g1f3', [], { incidence: 0.5 }), node('c2c4', [], { incidence: 0.5 })].map((root, index) =>
        index === 0
          ? { ...root, children: [node('g1f3,g8f6', [node('g1f3,g8f6,c2c4', [node('g1f3,g8f6,c2c4,e7e6')])])] }
          : { ...root, children: [node('c2c4,g8f6', [node('c2c4,g8f6,g1f3')])] },
      ),
    });
  });

  it('should autofill a gap with the most effective move and its needed replies', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: MOST_EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 4, removed: 0, remaining: false },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...lineMoves(white, 'e2e4'),
      autofilled('e2e4,e7e5', 'id-1'),
      autofilled('e2e4,e7e5,f1c4', 'id-2'),
      autofilled('e2e4,e7e5,f1c4,g8f6', 'id-3'),
      autofilled('e2e4,e7e5,f1c4,b8c6', 'id-4'),
    ]);
  });

  it('should stop autofilling a line at a winning position', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const evaluator = fakeEvaluator({ [epdOf('e2e4,e7e5,f1c4')]: cp(200) });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer, evaluator }),
      explorer,
      evaluator,
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: MOST_EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 2, removed: 0, remaining: false },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...lineMoves(white, 'e2e4'),
      autofilled('e2e4,e7e5', 'id-1'),
      autofilled('e2e4,e7e5,f1c4', 'id-2'),
    ]);
  });

  it('should keep autofilling after a reply unless it reaches a winning position', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({
      lichess: {
        ...autofillPositions(),
        [epdOf('e2e4,e7e5,f1c4,g8f6')]: position('e2e4,e7e5,f1c4,g8f6', [['d2d3', 500, 0.55]]),
        [epdOf('e2e4,e7e5,f1c4,b8c6')]: position('e2e4,e7e5,f1c4,b8c6', [['g1f3', 500, 0.55]]),
      },
    });
    const evaluator = fakeEvaluator({ [epdOf('e2e4,e7e5,f1c4,g8f6')]: cp(200) });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer, evaluator }),
      explorer,
      evaluator,
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: MOST_EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 5, removed: 0, remaining: false },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...lineMoves(white, 'e2e4'),
      autofilled('e2e4,e7e5', 'id-1'),
      autofilled('e2e4,e7e5,f1c4', 'id-2'),
      autofilled('e2e4,e7e5,f1c4,g8f6', 'id-3'),
      autofilled('e2e4,e7e5,f1c4,b8c6', 'id-4'),
      autofilled('e2e4,e7e5,f1c4,b8c6,g1f3', 'id-5'),
    ]);
  });

  it('should autofill from stored evaluations only', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const evaluator = networkEvaluator({}, cp(200));
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer, evaluator }),
      explorer,
      evaluator,
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: MOST_EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 4, removed: 0, remaining: false },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...lineMoves(white, 'e2e4'),
      autofilled('e2e4,e7e5', 'id-1'),
      autofilled('e2e4,e7e5,f1c4', 'id-2'),
      autofilled('e2e4,e7e5,f1c4,g8f6', 'id-3'),
      autofilled('e2e4,e7e5,f1c4,b8c6', 'id-4'),
    ]);
    expect(evaluator.networkRequests).toEqual([]);
  });

  it('should request the masters and engine data it lacks for the positions it fills', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const evaluator = fakeEvaluator();
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator,
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: MOST_EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 4, removed: 0, remaining: false },
    });
    expect({ explorer: explorer.prefetched, evaluator: evaluator.prefetched }).toEqual({
      explorer: [{ source: 'masters', epd: epdOf('e2e4,e7e5') }],
      // the position and its candidates played at least 50 times (not 2.Qh5)
      evaluator: [epdOf('e2e4,e7e5'), epdOf('e2e4,e7e5,g1f3'), epdOf('e2e4,e7e5,f1c4')],
    });
  });

  it('should not request the masters and engine data it already knows', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({
      lichess: autofillPositions(),
      masters: { [epdOf('e2e4,e7e5')]: autofillPositions()[epdOf('e2e4,e7e5')]! },
    });
    const evaluator = fakeEvaluator({
      [epdOf('e2e4,e7e5')]: cp(30),
      [epdOf('e2e4,e7e5,g1f3')]: cp(30),
      [epdOf('e2e4,e7e5,f1c4')]: cp(30),
    });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator,
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: MOST_EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 4, removed: 0, remaining: false },
    });
    expect({ explorer: explorer.prefetched, evaluator: evaluator.prefetched }).toEqual({
      explorer: [],
      evaluator: [],
    });
  });

  it('should never autofill a move losing 150 cp', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator({
        [epdOf('e2e4,e7e5')]: cp(40),
        [epdOf('e2e4,e7e5,f1c4')]: cp(-160),
        [epdOf('e2e4,e7e5,g1f3')]: cp(35),
      }),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: MOST_EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 2, removed: 0, remaining: false },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...lineMoves(white, 'e2e4'),
      autofilled('e2e4,e7e5', 'id-1'),
      autofilled('e2e4,e7e5,g1f3', 'id-2'),
    ]);
  });

  it('should autofill a gap whose only own move is disabled without choosing it', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    const [e4, e5, nf3] = lineMoves(white, 'e2e4,e7e5,g1f3');
    const stored = [e4!, e5!, { ...nf3!, disabled: true }];
    await moves.insert(stored);
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', {
        weights: { effectiveness: 0, soundness: 0, learnability: 6 },
        gapEpd: epdOf('e2e4,e7e5'),
      }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 3, removed: 0, remaining: false },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...stored,
      autofilled('e2e4,e7e5,f1c4', 'id-1'),
      autofilled('e2e4,e7e5,f1c4,g8f6', 'id-2'),
      autofilled('e2e4,e7e5,f1c4,b8c6', 'id-3'),
    ]);
  });

  it('should autofill every gap until the lookup budget runs out', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = networkExplorer(autofillPositions(), [epdOf('e2e4')]);
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request('/white-1/autofill', json('POST', { weights: MOST_EFFECTIVE, maxLookups: 1 }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 2, removed: 0, remaining: true },
    });
    expect({ moves: await moves.listByRepertoire(white.id), requests: explorer.networkRequests }).toEqual({
      moves: [...lineMoves(white, 'e2e4'), autofilled('e2e4,e7e5', 'id-1'), autofilled('e2e4,e7e5,f1c4', 'id-2')],
      requests: [epdOf('e2e4,e7e5')],
    });
  });

  it('should resume autofilling below a gap that is already answered', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    await moves.insert(lineMoves(white, 'e2e4,e7e5,f1c4'));
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: MOST_EFFECTIVE, gapEpd: epdOf('e2e4,e7e5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 2, removed: 0, remaining: false },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([
      ...lineMoves(white, 'e2e4,e7e5,f1c4'),
      autofilled('e2e4,e7e5,f1c4,g8f6', 'id-1'),
      autofilled('e2e4,e7e5,f1c4,b8c6', 'id-2'),
    ]);
  });

  it('should fail to autofill a position outside the repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: { effectiveness: 2, soundness: 2, learnability: 2 }, gapEpd: epdOf('d2d4,d7d5') }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: `No gap at ${epdOf('d2d4,d7d5')}` },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual(lineMoves(white, 'e2e4'));
  });

  it('should remove autofilled moves and the moves left unreachable', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const manual = lineMoves(white, 'e2e4,e7e5');
    await moves.insert([
      ...manual,
      autofilled('e2e4,e7e5,g1f3', 'a-1'),
      { ...lineMoves(white, 'e2e4,e7e5,g1f3,b8c6', 'x')[3]!, source: 'manual' },
    ]);
    const explorer = fakeExplorerClient();
    const autofiller = createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer }),
      explorer,
      evaluator: fakeEvaluator(),
      ids: sequentialIds(),
      clock: fixedClock(NOW),
    });
    const app = repertoiresRouterWith(db, { autofiller });

    const response = await app.request('/white-1/autofill', { method: 'DELETE' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 2 },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual(manual);
  });

  it('should count trimmable moves on a dry run', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const stored = trimScenario();
    await moves.insert(stored);
    const trimmer = createTrimmer({
      repertoires,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }) }),
    });
    const app = repertoiresRouterWith(db, { trimmer });

    const response = await app.request('/white-1/trim', json('POST', { dryRun: true }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 2 },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual(stored);
  });

  it('should trim non-manual moves below half the threshold', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    const stored = trimScenario();
    await moves.insert(stored);
    const trimmer = createTrimmer({
      repertoires,
      transactor: createSqliteTransactor(db),
      coverage: coverageCalculator(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }) }),
    });
    const app = repertoiresRouterWith(db, { trimmer });

    const response = await app.request('/white-1/trim', json('POST', { dryRun: false }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 2 },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([...stored.slice(0, 4), ...stored.slice(6)]);
  });
});

// Recorded band explorer values (1400-1600 blitz/rapid) along the onboarding line.
const E5_INCIDENCE = share('e2e4', 'e7e5');
const NC6_SHARE = share('e2e4,e7e5,g1f3', 'b8c6');
const BC5_SHARE = share('e2e4,e7e5,g1f3,b8c6,f1c4', 'f8c5');
const C5_INCIDENCE = share('e2e4', 'c7c5');
const E6_INCIDENCE = share('e2e4', 'e7e6');
const ONBOARDING_COVERAGE = 0.043964006516028734;
/** Black without moves only covers the replies to rare first moves. */
const EMPTY_BLACK_COVERAGE = 0.021972987932209698;

const white: Repertoire = {
  id: 'white-1' as RepertoireId,
  name: RepertoireName.parse('White openings'),
  side: 'white',
  createdAt: '2026-11-01T00:00:00.000Z',
};
const black: Repertoire = {
  id: 'black-1' as RepertoireId,
  name: RepertoireName.parse('Black openings'),
  side: 'black',
  createdAt: '2026-11-02T00:00:00.000Z',
};

/** The router with the services the test builds; the routes it does not exercise get default services. */
function repertoiresRouterWith(db: Database, services: Partial<RepertoiresRouterDeps>) {
  return repertoiresRouter({ ...otherServices(db), ...services });
}

function otherServices(db: Database): RepertoiresRouterDeps {
  const repertoires = createSqliteRepertoireRepository(db);
  const moves = createSqliteRepertoireMoveRepository(db);
  const cards = createSqliteSrsCardRepository(db);
  const explorer = fakeExplorerClient();
  const evaluator = fakeEvaluator();
  const clock = fixedClock(NOW);
  const coverage = coverageCalculator(db, { explorer });
  return {
    manager: createRepertoireManager({ repertoires, ids: sequentialIds(), clock }),
    overviewer: createRepertoireOverviewer({
      repertoires,
      cards,
      coverage,
      explorer,
      evaluator,
      openings: fakeOpeningBook(),
      clock,
    }),
    moveEditor: createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock }),
      undoTokens: sequentialIds('undo'),
      ids: sequentialIds(),
      clock,
    }),
    coverage,
    autofiller: createAutofiller({
      repertoires,
      moves,
      transactor: createSqliteTransactor(db),
      coverage,
      explorer,
      evaluator,
      ids: sequentialIds(),
      clock,
    }),
    trimmer: createTrimmer({ repertoires, transactor: createSqliteTransactor(db), coverage }),
    treeBuilder: createTreeBuilder({ repertoires, cards, coverage, clock }),
  };
}

/** Coverage over the given fakes; the repositories and ports no test observes are filled in. */
function coverageCalculator(db: Database, deps: Partial<CoverageCalculatorDeps> = {}) {
  return createCoverageCalculator({
    repertoires: createSqliteRepertoireRepository(db),
    moves: createSqliteRepertoireMoveRepository(db),
    settings: createSqliteSettingsRepository(db),
    cache: createSqliteCoverageCacheRepository(db),
    explorer: fakeExplorerClient(),
    openings: fakeOpeningBook(),
    evaluator: fakeEvaluator(),
    clock: fixedClock(NOW),
    ...deps,
  });
}

function lineMoves(
  repertoire: Repertoire,
  line: string,
  idPrefix = repertoire.id as string,
  source: MoveSource = 'manual',
) {
  return (playLine(line.split(',') as Line) ?? []).map((played, index): RepertoireMove => ({
    id: RepertoireMoveId.parse(`${idPrefix}-${index}`),
    repertoireId: repertoire.id,
    epd: played.epdBefore,
    uci: played.uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: played.side === repertoire.side,
    source,
    disabled: false,
    createdAt: '2026-11-15T00:00:00.000Z',
  }));
}

function autofilled(line: string, id: string): RepertoireMove {
  const last = lineMoves(white, line, 'x', 'autofill').at(-1)!;
  return { ...last, id: RepertoireMoveId.parse(id), createdAt: NOW };
}

/** 1.e4 e5 → Bc4 (best peer score) or Nf3 (most played); after 2.Bc4: Nf6 63%, Nc6 32%, a6 5% (below threshold). */
function autofillPositions(): Record<string, ExplorerPosition> {
  return {
    [epdOf('e2e4')]: position('e2e4', [
      ['e7e5', 600, 0.5],
      ['c7c5', 400, 0.5],
    ]),
    [epdOf('e2e4,e7e5')]: position('e2e4,e7e5', [
      ['g1f3', 1000, 0.52],
      ['f1c4', 400, 0.6],
      ['d1h5', 40, 0.9],
    ]),
    [epdOf('e2e4,e7e5,f1c4')]: position('e2e4,e7e5,f1c4', [
      ['g8f6', 600, 0.5],
      ['b8c6', 300, 0.5],
      ['a7a6', 50, 0.5],
    ]),
  };
}

/** `whiteScore` of each move from White's view (the mover's at White turns). */
function position(line: string, moves: readonly [string, number, number][]): ExplorerPosition {
  const epd = epdOf(line);
  const explorerMoves = moves.map(([uci, games, whiteScore]) => {
    const played = playUci(epd, uci)!;
    const white = Math.round(games * whiteScore);
    return { uci: played.uci, san: played.san as San, results: { white, draws: 0, black: games - white } };
  });
  const results = explorerMoves.reduce(
    (sum, move) => ({ white: sum.white + move.results.white, draws: 0, black: sum.black + move.results.black }),
    { white: 0, draws: 0, black: 0 },
  );
  return { results, moves: explorerMoves, topGames: [] };
}

/** Explorer whose cache holds only `cached` positions; other lookups count as network requests. */
function networkExplorer(seed: Record<string, ExplorerPosition>, cached: readonly Epd[]) {
  const fake = fakeExplorerClient({ lichess: seed });
  const networkRequests: Epd[] = [];
  return {
    ...fake,
    networkRequests,
    lichess: async (epd: Epd, band: Parameters<ExplorerClient['lichess']>[1], options?: { cacheOnly?: boolean }) => {
      if (cached.includes(epd)) return fake.lichess(epd, band);
      if (options?.cacheOnly) return undefined;
      networkRequests.push(epd);
      return fake.lichess(epd, band);
    },
  };
}

/** Evaluator whose cache holds only `stored` evaluations; other lookups count as network requests answering `answer`. */
function networkEvaluator(stored: Record<string, Evaluation>, answer: Evaluation) {
  const fake = fakeEvaluator(stored);
  const networkRequests: Epd[] = [];
  return {
    ...fake,
    networkRequests,
    evaluate: async (epd: Epd, options?: { cacheOnly?: boolean }) => {
      const cached = await fake.evaluate(epd);
      if (cached || options?.cacheOnly) return cached;
      networkRequests.push(epd);
      return answer;
    },
  };
}

/** Onboarding line plus autofilled 1…a6 2.Nf3 (rare, removed) and manual 1…h6 2.d4 (rare, kept). */
function trimScenario(): RepertoireMove[] {
  const rare = (line: string, prefix: string, source: MoveSource) => lineMoves(white, line, prefix, source).slice(1);
  return [
    ...lineMoves(white, 'e2e4,e7e5,g1f3,b8c6'),
    ...rare('e2e4,a7a6,g1f3', 'a', 'autofill'),
    ...rare('e2e4,h7h6,d2d4', 'h', 'manual'),
  ];
}

function reviewedCard(moveId: string, dueAt: string): SrsCard {
  return {
    moveId: RepertoireMoveId.parse(moveId),
    state: 2,
    stability: 5,
    difficulty: 5,
    dueAt,
    lastReviewAt: '2026-11-28T12:00:00.000Z',
    reps: 2,
    lapses: 0,
    learningSteps: 0,
    scheduledDays: 5,
  };
}

function reviewOf(move: RepertoireMove) {
  return { moveId: move.id, sessionId: PracticeSessionId.parse('s-1'), outcome: 'correct' as const, reviewedAt: NOW };
}

function cp(value: number): Evaluation {
  return { cp: value, depth: 30, source: 'cloud' };
}

function share(line: string, uci: string): number {
  const recorded = recordedLichess()[epdOf(line)]!;
  const total = recorded.results.white + recorded.results.draws + recorded.results.black;
  const move = recorded.moves.find((candidate) => candidate.uci === uci)!;
  return (move.results.white + move.results.draws + move.results.black) / total;
}

function json(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } };
}
