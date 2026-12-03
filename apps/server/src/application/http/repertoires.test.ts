import { describe, expect, it } from 'vitest';
import { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { CoverageThreshold } from '@chessbook/domain/settings/coverage-threshold';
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
import { createCoverageCalculator } from '../../domain/services/coverage-calculator';
import { createMoveEditor } from '../../domain/services/move-editor';
import { createRepertoireManager } from '../../domain/services/repertoire-manager';
import { createRepertoireOverviewer } from '../../domain/services/repertoire-overviewer';
import { createTreeBuilder } from '../../domain/services/tree-builder';
import { createTrimmer } from '../../domain/services/trimmer';
import type { Evaluator } from '../../infrastructure/repositories/cloud-eval-evaluator';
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
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import { fixedClock, type Clock } from '../../infrastructure/shared/clock';
import type { Database } from '../../infrastructure/shared/database';
import { sequentialIds } from '../../infrastructure/shared/id-generator';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { fakeEvaluator } from '../../infrastructure/testing/fake-evaluator';
import { fakeExplorerClient } from '../../infrastructure/testing/fake-explorer-client';
import { fakeOpeningBook } from '../../infrastructure/testing/fake-opening-book';
import { repertoiresRouter } from './repertoires';

const NOW = '2026-11-30T12:00:00.000Z';
const ONBOARDING_LINE = 'e2e4,e7e5,g1f3,b8c6,f1c4,f8c5,d2d3';
const BAND = { ratings: [1400, 1600], speeds: ['blitz', 'rapid'], key: '1400,1600|blitz,rapid' };

describe('repertoire routes', () => {
  it('should list repertoire summaries', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(white);
    await repertoires.insert(black);
    await moves.insert(lineMoves(white, ONBOARDING_LINE));
    const app = repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }) });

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

  it('should create a repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const app = repertoiresApp(db);

    const response = await app.request('/', json('POST', { name: 'Gambits', side: 'white' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 201,
      body: { id: 'id-1', name: 'Gambits', side: 'white' },
    });
    expect(await repertoires.list()).toEqual([{ id: 'id-1', name: 'Gambits', side: 'white', createdAt: NOW }]);
  });

  it('should fail to create a repertoire with an invalid side', async () => {
    const db = await testDatabase();
    const app = repertoiresApp(db);

    const response = await app.request('/', json('POST', { name: 'Gambits', side: 'green' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid option: expected one of "white"|"black"' },
    });
  });

  it('should update name and coverage threshold', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    const app = repertoiresApp(db);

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
    const app = repertoiresApp(db);

    const response = await app.request('/white-1', json('PATCH', { coverageThreshold: null }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { id: white.id, name: white.name, side: 'white' },
    });
    expect(await repertoires.list()).toEqual([white]);
  });

  it('should fail to update an unknown repertoire', async () => {
    const db = await testDatabase();
    const app = repertoiresApp(db);

    const response = await app.request('/nope', json('PATCH', { name: 'Main' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Repertoire nope not found' },
    });
  });

  it('should delete a repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    await repertoires.insert(white);
    await repertoires.insert(black);
    const app = repertoiresApp(db);

    const response = await app.request('/white-1', { method: 'DELETE' });

    expect(response.status).toEqual(204);
    expect(await repertoires.list()).toEqual([black]);
  });

  it('should fail to delete an unknown repertoire', async () => {
    const db = await testDatabase();
    const app = repertoiresApp(db);

    const response = await app.request('/nope', { method: 'DELETE' });

    expect(response.status).toEqual(404);
  });

  it.each([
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
    const app = repertoiresApp(db);

    const response = await app.request(path, init);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Repertoire nope not found' },
    });
  });

  it('should fail to disable a move not in the repertoire', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const app = repertoiresApp(db);

    const response = await app.request(
      '/white-1/moves',
      json('PATCH', { epd: epdOf(''), uci: 'e2e4', disabled: true }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Move e2e4 not in repertoire' },
    });
  });

  it('should give the overview of the onboarding line', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const explorer = fakeExplorerClient({ lichess: recordedLichess() });
    const evaluator = fakeEvaluator();
    const openings = fakeOpeningBook({ [epdOf('e2e4,c7c5')]: { eco: 'B20', name: 'Sicilian Defense' } });
    const app = repertoiresApp(db, { explorer, evaluator, openings });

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
    await createSqliteRepertoireRepository(db).insert({
      ...white,
      coverageThreshold: CoverageThreshold.parse(1 / 150),
    });
    const app = repertoiresApp(db);

    const response = await app.request('/white-1/overview');

    const body = (await response.json()) as { threshold: number; ownThreshold?: number };
    expect({ threshold: body.threshold, ownThreshold: body.ownThreshold }).toEqual({
      threshold: 1 / 150,
      ownThreshold: 1 / 150,
    });
  });

  it('should report updating and prefetch positions missing from the explorer cache', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient();
    const app = repertoiresApp(db, { explorer });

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

  it('should reuse the memoised coverage while the repertoire is unchanged', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    await repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }) }).request('/');
    const app = repertoiresApp(db, { explorer: fakeExplorerClient() });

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

  it('should weight mastery by incidence and count due moves', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = lineMoves(white, ONBOARDING_LINE);
    await createSqliteRepertoireMoveRepository(db).insert(moves);
    const reviewed = reviewedCard('white-1-0', '2026-12-05T12:00:00.000Z');
    await createSqliteSrsCardRepository(db).save(reviewed);
    await createSqliteSrsCardRepository(db).save(reviewedCard('white-1-2', '2026-11-29T12:00:00.000Z'));
    const app = repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }) });

    const response = await app.request('/white-1/overview');

    const body = (await response.json()) as Record<string, unknown>;
    const e4Recall = cardMastery(reviewed, new Date(NOW));
    const nf3Recall = cardMastery(reviewedCard('white-1-2', '2026-11-29T12:00:00.000Z'), new Date(NOW));
    const [e4, nf3, bc4, d3] = [1, E5_INCIDENCE, E5_INCIDENCE * NC6_SHARE, E5_INCIDENCE * NC6_SHARE * BC5_SHARE];
    expect({ mastery: body.mastery, dueCount: body.dueCount, nextDueAt: body.nextDueAt }).toEqual({
      mastery: expect.closeTo((e4 * e4Recall + nf3 * nf3Recall) / (e4 + nf3 + bc4 + d3), 9),
      dueCount: 3,
      nextDueAt: '2026-12-05T12:00:00.000Z',
    });
  });

  it('should fail to give the overview of an unknown repertoire', async () => {
    const db = await testDatabase();
    const app = repertoiresApp(db);

    const response = await app.request('/nope/overview');

    expect(response.status).toEqual(404);
  });

  it('should add a line', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    await moves.insert(lineMoves(white, 'e2e4,e7e5'));
    const app = repertoiresApp(db);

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
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const app = repertoiresApp(db);

    const responses = await Promise.all([
      app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e7e5', 'g1f3'] })),
      app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e7e5', 'f1c4'] })),
    ]);

    expect(await Promise.all(responses.map(async (r) => ({ status: r.status, body: await r.json() })))).toEqual([
      { status: 200, body: { added: 3, removed: 0 } },
      { status: 200, body: { added: 1, removed: 0 } },
    ]);
    expect((await moves.listByRepertoire(white.id)).map((move) => move.uci)).toEqual(['e2e4', 'e7e5', 'g1f3', 'f1c4']);
  });

  it('should add an alternative own move', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(black);
    const moves = createSqliteRepertoireMoveRepository(db);
    await moves.insert(lineMoves(black, 'e2e4,e7e5'));
    const app = repertoiresApp(db);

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
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const app = repertoiresApp(db);

    const response = await app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e2e4'] }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Illegal line e2e4 e2e4' },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([]);
  });

  it('should fail to add a line with an invalid move', async () => {
    const db = await testDatabase();
    const app = repertoiresApp(db);

    const response = await app.request('/white-1/moves', json('POST', { line: ['castle'] }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid UCI move' },
    });
  });

  it('should remove a move with the moves it made unreachable', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const stored = [...lineMoves(white, 'e2e4,e7e5,g1f3,b8c6'), ...lineMoves(white, 'e2e4,c7c5,g1f3', 'b').slice(1)];
    await moves.insert(stored);
    const app = repertoiresApp(db);

    const response = await app.request('/white-1/moves', json('DELETE', { epd: epdOf('e2e4,e7e5'), uci: 'g1f3' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 2 },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual([stored[0], stored[1], ...stored.slice(4)]);
  });

  it('should restore a removed move exactly with its card, reviews and note', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const reviews = createSqliteReviewLogRepository(db);
    const notes = createSqliteNoteRepository(db);
    const [e4, e5, nf3] = lineMoves(white, 'e2e4,e7e5,g1f3', 'w', 'autofill');
    const disabled = { ...nf3!, disabled: true };
    await moves.insert([e4!, e5!, disabled]);
    await cards.save(reviewedCard(disabled.id, NOW));
    const review = {
      moveId: disabled.id,
      sessionId: PracticeSessionId.parse('s-1'),
      outcome: 'correct' as const,
      reviewedAt: NOW,
    };
    await reviews.insert(review);
    const note = { repertoireId: white.id, epd: disabled.epd, uci: disabled.uci, text: NoteText.parse('Develop') };
    await notes.save(note);
    const app = repertoiresApp(db);

    const removed = await app.request('/white-1/moves', json('DELETE', { epd: disabled.epd, uci: disabled.uci }));
    const removedBody = (await removed.json()) as { undoToken: string };
    const restored = await app.request('/white-1/moves/restore', json('POST', { token: removedBody.undoToken }));

    expect({
      removed: removedBody,
      restored: { status: restored.status, body: await restored.json() },
      moves: await moves.listByRepertoire(white.id),
      card: await cards.findByMoveId(disabled.id),
      reviews: await reviews.listByMove(disabled.id),
      notes: await notes.listByRepertoire(white.id),
    }).toEqual({
      removed: { added: 0, removed: 1, undoToken: 'undo-1' },
      restored: { status: 200, body: { added: 1, removed: 0 } },
      moves: [e4, e5, disabled],
      card: reviewedCard(disabled.id, NOW),
      reviews: [review],
      notes: [note],
    });
  });

  it('should fail to restore a removed move twice', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4,e7e5'));
    const app = repertoiresApp(db);

    await app.request('/white-1/moves', json('DELETE', { epd: epdOf('e2e4'), uci: 'e7e5' }));
    const first = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));
    const second = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));

    expect({ first: first.status, second: { status: second.status, body: await second.json() } }).toEqual({
      first: 200,
      second: { status: 409, body: { error: 'Nothing to undo: the removal expired' } },
    });
  });

  it('should fail to restore a removed move that was saved again', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    await moves.insert(lineMoves(white, 'e2e4,e7e5', 'w', 'autofill'));
    const app = repertoiresApp(db);

    await app.request('/white-1/moves', json('DELETE', { epd: epdOf('e2e4'), uci: 'e7e5' }));
    await app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e7e5'] }));
    const restored = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));

    expect({
      status: restored.status,
      sources: (await moves.listByRepertoire(white.id)).map((move) => move.source),
    }).toEqual({ status: 409, sources: ['autofill', 'manual'] });
  });

  it('should fail to restore a removed move after it expired', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4,e7e5'));
    const clock = fixedClock(NOW);
    const app = repertoiresApp(db, { clock });

    await app.request('/white-1/moves', json('DELETE', { epd: epdOf('e2e4'), uci: 'e7e5' }));
    clock.advance(REMOVED_MOVE_TTL_MS);
    const restored = await app.request('/white-1/moves/restore', json('POST', { token: 'undo-1' }));

    expect(restored.status).toEqual(409);
  });

  it('should delete the notes of removed moves', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4,e7e5,g1f3'));
    const notes = createSqliteNoteRepository(db);
    const kept = { repertoireId: white.id, epd: epdOf(''), uci: 'e2e4' as Uci, text: NoteText.parse('Best by test') };
    await notes.save(kept);
    await notes.save({
      repertoireId: white.id,
      epd: epdOf('e2e4,e7e5'),
      uci: 'g1f3' as Uci,
      text: NoteText.parse('Develop'),
    });
    const app = repertoiresApp(db);

    await app.request('/white-1/moves', json('DELETE', { epd: epdOf('e2e4'), uci: 'e7e5' }));
    await app.request('/white-1/moves', json('POST', { line: ['e2e4', 'e7e5', 'g1f3'] }));

    expect(await notes.listByRepertoire(white.id)).toEqual([kept]);
  });

  it('should fail to remove a move not in the repertoire', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const app = repertoiresApp(db);

    const response = await app.request('/white-1/moves', json('DELETE', { epd: epdOf(''), uci: 'e2e4' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Move e2e4 not in repertoire' },
    });
  });

  it('should disable a move', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const [e4] = lineMoves(white, 'e2e4');
    await moves.insert([e4!]);
    const app = repertoiresApp(db);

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
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const [e4] = lineMoves(white, 'e2e4');
    await moves.insert([e4!]);
    const app = repertoiresApp(db);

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
  });

  it('should save a note on a position written with a useless en passant square', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4,e7e5'));
    const notes = createSqliteNoteRepository(db);
    const app = repertoiresApp(db);

    const response = await app.request(
      '/white-1/notes',
      json('PUT', { epd: epdOf('e2e4').replace(/ -$/, ' e3'), uci: 'e7e5', text: 'Symmetric' }),
    );

    expect({ status: response.status, stored: await notes.listByRepertoire(white.id) }).toEqual({
      status: 204,
      stored: [{ repertoireId: 'white-1', epd: epdOf('e2e4'), uci: 'e7e5', text: 'Symmetric' }],
    });
  });

  it('should save and delete notes', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4,e7e5'));
    const notes = createSqliteNoteRepository(db);
    const app = repertoiresApp(db);

    const saved = await app.request(
      '/white-1/notes',
      json('PUT', { epd: epdOf(''), uci: 'e2e4', text: 'Best by test' }),
    );
    const stored = await notes.listByRepertoire(white.id);
    const deleted = await app.request('/white-1/notes', json('PUT', { epd: epdOf(''), uci: 'e2e4', text: '' }));

    expect({
      saved: saved.status,
      stored,
      deleted: deleted.status,
      after: await notes.listByRepertoire(white.id),
    }).toEqual({
      saved: 204,
      stored: [{ repertoireId: 'white-1', epd: epdOf(''), uci: 'e2e4', text: 'Best by test' }],
      deleted: 204,
      after: [],
    });
  });

  it('should fail to save a note on a move not in the repertoire', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const app = repertoiresApp(db);

    const response = await app.request('/white-1/notes', json('PUT', { epd: epdOf(''), uci: 'd2d4', text: 'x' }));

    expect(response.status).toEqual(404);
  });

  it('should list the biggest gaps', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, ONBOARDING_LINE));
    const openings = fakeOpeningBook({ [epdOf('e2e4,c7c5')]: { eco: 'B20', name: 'Sicilian Defense' } });
    const app = repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }), openings });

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

  it('should build the tree expanding transpositions once', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert([
      ...lineMoves(white, 'g1f3,g8f6,c2c4,e7e6'),
      ...lineMoves(white, 'c2c4,g8f6,g1f3', 'b'),
    ]);
    const app = repertoiresApp(db);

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
    await createSqliteRepertoireRepository(db).insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    const moves = createSqliteRepertoireMoveRepository(db);
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = fakeExplorerClient({ lichess: autofillPositions() });
    const app = repertoiresApp(db, { explorer });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: { effectiveness: 6, soundness: 0, learnability: 0 }, gapEpd: epdOf('e2e4,e7e5') }),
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

  it('should never autofill a move losing 150 cp', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    const moves = createSqliteRepertoireMoveRepository(db);
    await moves.insert(lineMoves(white, 'e2e4'));
    const evaluator = fakeEvaluator({
      [epdOf('e2e4,e7e5')]: cp(40),
      [epdOf('e2e4,e7e5,f1c4')]: cp(-160),
      [epdOf('e2e4,e7e5,g1f3')]: cp(35),
    });
    const app = repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: autofillPositions() }), evaluator });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: { effectiveness: 6, soundness: 0, learnability: 0 }, gapEpd: epdOf('e2e4,e7e5') }),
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

  it('should autofill every gap until the lookup budget runs out', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    const moves = createSqliteRepertoireMoveRepository(db);
    await moves.insert(lineMoves(white, 'e2e4'));
    const explorer = networkExplorer(autofillPositions(), [epdOf('e2e4')]);
    const app = repertoiresApp(db, { explorer });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: { effectiveness: 6, soundness: 0, learnability: 0 }, maxLookups: 1 }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 2, removed: 0, remaining: true },
    });
    expect({ moves: await moves.listByRepertoire(white.id), requests: explorer.networkRequests }).toEqual({
      moves: [...lineMoves(white, 'e2e4'), autofilled('e2e4,e7e5', 'id-1'), autofilled('e2e4,e7e5,f1c4', 'id-2')],
      requests: [epdOf('e2e4,e7e5')],
    });
  });

  it('should fail to autofill a position outside the repertoire', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    await createSqliteRepertoireMoveRepository(db).insert(lineMoves(white, 'e2e4'));
    const app = repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: autofillPositions() }) });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: { effectiveness: 2, soundness: 2, learnability: 2 }, gapEpd: epdOf('d2d4,d7d5') }),
    );

    expect(response.status).toEqual(404);
  });

  it('should resume autofilling below a gap that is already answered', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert({ ...white, coverageThreshold: CoverageThreshold.parse(0.05) });
    const moves = createSqliteRepertoireMoveRepository(db);
    await moves.insert(lineMoves(white, 'e2e4,e7e5,f1c4'));
    const app = repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: autofillPositions() }) });

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: { effectiveness: 6, soundness: 0, learnability: 0 }, gapEpd: epdOf('e2e4,e7e5') }),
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

  it('should fail to autofill with weights not adding up to 6', async () => {
    const db = await testDatabase();
    const app = repertoiresApp(db);

    const response = await app.request(
      '/white-1/autofill',
      json('POST', { weights: { effectiveness: 3, soundness: 3, learnability: 3 } }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Assign exactly 6 points' },
    });
  });

  it('should remove autofilled moves and the moves left unreachable', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const manual = lineMoves(white, 'e2e4,e7e5');
    await moves.insert([
      ...manual,
      autofilled('e2e4,e7e5,g1f3', 'a-1'),
      { ...lineMoves(white, 'e2e4,e7e5,g1f3,b8c6', 'x')[3]!, source: 'manual' },
    ]);
    const app = repertoiresApp(db);

    const response = await app.request('/white-1/autofill', { method: 'DELETE' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 2 },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual(manual);
  });

  it('should count trimmable moves on a dry run', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const stored = trimScenario();
    await moves.insert(stored);
    const app = repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }) });

    const response = await app.request('/white-1/trim', json('POST', { dryRun: true }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { added: 0, removed: 2 },
    });
    expect(await moves.listByRepertoire(white.id)).toEqual(stored);
  });

  it('should trim non-manual moves below half the threshold', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(white);
    const moves = createSqliteRepertoireMoveRepository(db);
    const stored = trimScenario();
    await moves.insert(stored);
    const app = repertoiresApp(db, { explorer: fakeExplorerClient({ lichess: recordedLichess() }) });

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

function repertoiresApp(
  db: Database,
  ports: { explorer?: ExplorerClient; evaluator?: Evaluator; openings?: OpeningBook; clock?: Clock } = {},
) {
  const repertoires = createSqliteRepertoireRepository(db);
  const moves = createSqliteRepertoireMoveRepository(db);
  const cards = createSqliteSrsCardRepository(db);
  const explorer = ports.explorer ?? fakeExplorerClient();
  const evaluator = ports.evaluator ?? fakeEvaluator();
  const clock = ports.clock ?? fixedClock(NOW);
  const ids = sequentialIds();
  const openings = ports.openings ?? fakeOpeningBook();
  const coverage = createCoverageCalculator({
    repertoires,
    moves,
    settings: createSqliteSettingsRepository(db),
    cache: createSqliteCoverageCacheRepository(db),
    explorer,
    openings,
    clock,
  });
  return repertoiresRouter({
    manager: createRepertoireManager({ repertoires, ids, clock }),
    overviewer: createRepertoireOverviewer({ repertoires, cards, coverage, explorer, evaluator, openings, clock }),
    moveEditor: createMoveEditor({
      repertoires,
      moves,
      notes: createSqliteNoteRepository(db),
      transactor: createSqliteTransactor(db),
      stash: createInMemoryRemovedMoveStash({ clock }),
      undoTokens: sequentialIds('undo'),
      ids,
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
      ids,
      clock,
    }),
    trimmer: createTrimmer({ repertoires, transactor: createSqliteTransactor(db), coverage }),
    treeBuilder: createTreeBuilder({ repertoires, cards, coverage, clock }),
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
