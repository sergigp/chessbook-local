import { describe, expect, it } from 'vitest';
import { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import type { Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine, playLine } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import type { RandomSource } from '../../domain/practice/practice-engine';
import { createPracticeSession, type PracticeState } from '../../domain/practice/practice-session';
import type { ReviewLog, ReviewOutcome } from '../../domain/practice/review-log';
import { newSrsCard, reviewSrsCard, type SrsCard } from '../../domain/practice/srs-card';
import { createPracticeAnswerer } from '../../domain/services/practice-answerer';
import { createPracticeHinter } from '../../domain/services/practice-hinter';
import { createPracticeOverviewReader } from '../../domain/services/practice-overview-reader';
import { createPracticeResetter } from '../../domain/services/practice-resetter';
import { createPracticeScopeLoader } from '../../domain/services/practice-scope-loader';
import { createPracticeSessionReader } from '../../domain/services/practice-session-reader';
import { createPracticeSessionStarter } from '../../domain/services/practice-session-starter';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import { createSqliteDailyActivityRepository } from '../../infrastructure/repositories/sqlite-daily-activity-repository';
import { createSqliteNoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import { createSqlitePracticeSessionRepository } from '../../infrastructure/repositories/sqlite-practice-session-repository';
import { createSqliteRepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteReviewLogRepository } from '../../infrastructure/repositories/sqlite-review-log-repository';
import { createSqliteSettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import { createSqliteSrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import { fixedClock, type Clock } from '../../infrastructure/shared/clock';
import type { Database } from '../../infrastructure/shared/database';
import { sequentialIds } from '../../infrastructure/shared/id-generator';
import { openDatabaseUnmigrated } from '../../infrastructure/testing/unmigrated-database';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { fakeExplorerClient } from '../../infrastructure/testing/fake-explorer-client';
import { fakeOpeningBook } from '../../infrastructure/testing/fake-opening-book';
import { practiceRouter } from './practice';

const NOW = '2026-11-30T18:00:00.000Z';
const ONBOARDING = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3'];

describe('practice routes', () => {
  it('should practice the onboarding line with mistakes, hints and re-asked cards', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [ONBOARDING]);
    await createSqliteNoteRepository(db).save({
      repertoireId: 'white' as RepertoireId,
      epd: epdAt(ONBOARDING.slice(0, 4)),
      uci: 'f1c4' as Uci,
      text: NoteText.parse('Aim at f7'),
    });
    const openingBook = fakeOpeningBook({ [epdAt(ONBOARDING.slice(0, 5))]: { eco: 'C50', name: 'Italian Game' } });
    const app = practiceApp(db, { openingBook });

    const started = await post(app, '/sessions', {});
    const afterE4 = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
    const wrongNf3 = await post(app, '/sessions/id-1/answers', { uci: 'b1c3' });
    const afterNf3 = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });
    const openingHint = await post(app, '/sessions/id-1/hint');
    const afterBc4 = await post(app, '/sessions/id-1/answers', { uci: 'f1c4' });
    await post(app, '/sessions/id-1/hint');
    const revealed = await post(app, '/sessions/id-1/hint');
    const afterD3 = await post(app, '/sessions/id-1/answers', { uci: 'd2d3' });
    const retryNf3 = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });
    const done = await post(app, '/sessions/id-1/answers', { uci: 'd2d3' });

    const step = { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 4 };
    expect(started).toEqual({ status: 201, body: step });
    expect(afterE4).toEqual({
      status: 200,
      body: { ...step, line: ONBOARDING.slice(0, 2), dueRemaining: 3, correct: 1, lastResult: 'correct' },
    });
    expect(wrongNf3).toEqual({
      status: 200,
      body: {
        ...step,
        line: ONBOARDING.slice(0, 2),
        dueRemaining: 3,
        correct: 1,
        wrong: 1,
        lastResult: 'wrong',
        wrongUci: 'b1c3',
      },
    });
    expect(afterNf3).toEqual({
      status: 200,
      body: { ...step, line: ONBOARDING.slice(0, 4), dueRemaining: 3, correct: 2, wrong: 1, lastResult: 'correct' },
    });
    expect(openingHint).toEqual({ status: 200, body: { level: 1, openingName: 'Italian Game', note: 'Aim at f7' } });
    expect(afterBc4).toEqual({
      status: 200,
      body: {
        ...step,
        line: ONBOARDING.slice(0, 6),
        openingName: 'Italian Game',
        dueRemaining: 2,
        correct: 3,
        wrong: 1,
        lastResult: 'correct',
      },
    });
    expect(revealed).toEqual({ status: 200, body: { level: 2, openingName: 'Italian Game', uci: 'd2d3', san: 'd3' } });
    expect(afterD3).toEqual({
      status: 200,
      body: { ...step, line: ONBOARDING.slice(0, 2), dueRemaining: 2, correct: 4, wrong: 1, lastResult: 'correct' },
    });
    expect(retryNf3).toEqual({
      status: 200,
      body: {
        ...step,
        line: ONBOARDING.slice(0, 6),
        openingName: 'Italian Game',
        dueRemaining: 1,
        correct: 5,
        wrong: 1,
        lastResult: 'correct',
      },
    });
    const cards = await createSqliteSrsCardRepository(db).listAll();
    expect(done).toEqual({
      status: 200,
      body: {
        ...step,
        status: 'done',
        line: ONBOARDING,
        openingName: 'Italian Game',
        dueRemaining: 0,
        correct: 6,
        wrong: 1,
        lastResult: 'correct',
        summary: {
          practiced: 4,
          correct: 1,
          accuracy: 0.25,
          mastery: expect.closeTo(0.0425, 3),
          nextDueAt: '2026-12-01T18:00:00.000Z',
        },
      },
    });
    expect(cards.map(({ moveId, reps, dueAt }) => ({ moveId, reps, dueAt }))).toEqual([
      { moveId: onboardingId(1), reps: 1, dueAt: '2026-12-03T18:00:00.000Z' },
      { moveId: onboardingId(3), reps: 1, dueAt: '2026-12-02T18:00:00.000Z' },
      { moveId: onboardingId(5), reps: 1, dueAt: '2026-12-02T18:00:00.000Z' },
      { moveId: onboardingId(7), reps: 1, dueAt: '2026-12-01T18:00:00.000Z' },
    ]);
    expect(await createSqliteReviewLogRepository(db).list()).toEqual([
      log(onboardingId(1), 'correct'),
      log(onboardingId(3), 'wrong'),
      log(onboardingId(3), 'correct'),
      log(onboardingId(5), 'hinted'),
      log(onboardingId(7), 'revealed'),
      log(onboardingId(3), 'correct'),
      log(onboardingId(7), 'correct'),
    ]);
    expect(await createSqliteDailyActivityRepository(db).list()).toEqual([{ date: '2026-11-30', movesPracticed: 4 }]);
  });
  it('should finish at once with the next due date if nothing is due', async () => {
    const db = await testDatabase();
    const moves = await seedRepertoire(db, 'white', 'white', [ONBOARDING]);
    const cards = createSqliteSrsCardRepository(db);
    for (const [index, move] of moves.filter(({ mine }) => mine).entries())
      await cards.save(dueLater(move.id, index + 1));
    const app = practiceApp(db);

    const started = await post(app, '/sessions', {});
    const reloaded = await get(app, '/sessions/id-1');

    const done = {
      ...emptyStep('id-1'),
      status: 'done',
      summary: {
        practiced: 0,
        correct: 0,
        accuracy: 0,
        mastery: expect.closeTo(0.0769, 3),
        nextDueAt: '2026-12-01T18:00:00.000Z',
      },
    };
    expect(started).toEqual({ status: 201, body: done });
    expect(reloaded).toEqual({ status: 200, body: done });
  });

  it('should cap the session at the remaining daily goal', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [ONBOARDING]);
    await createSqliteSettingsRepository(db).save({ ...DEFAULT_SETTINGS, dailyGoal: 3 });
    await createSqliteDailyActivityRepository(db).save({ date: '2026-11-30', movesPracticed: 2 });
    const app = practiceApp(db);

    const response = await post(app, '/sessions', { repertoireId: 'white' });

    expect(response).toEqual({
      status: 201,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1 },
    });
  });

  it('should practice every due move when asked for all', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [ONBOARDING]);
    await createSqliteDailyActivityRepository(db).save({ date: '2026-11-30', movesPracticed: 10 });
    const app = practiceApp(db);

    const response = await post(app, '/sessions', { all: true });

    expect(response).toEqual({
      status: 201,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 4 },
    });
  });

  it('should continue with a likely reply leading to a due move, then jump', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [
      ['e2e4', 'e7e5', 'g1f3'],
      ['e2e4', 'c7c5', 'g1f3'],
    ]);
    const explorer = fakeExplorerClient({ lichess: { [epdAt(['e2e4'])]: explorerPosition({ e7e5: 60, c7c5: 40 }) } });
    const app = practiceApp(db, { explorer, random: () => 0.7 });

    await post(app, '/sessions', {});
    const afterE4 = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
    const afterNf3 = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });

    const step = { ...emptyStep('id-1'), repertoireId: 'white', lastResult: 'correct' };
    expect(afterE4).toEqual({ status: 200, body: { ...step, line: ['e2e4', 'c7c5'], dueRemaining: 2, correct: 1 } });
    expect(afterNf3).toEqual({ status: 200, body: { ...step, line: ['e2e4', 'e7e5'], dueRemaining: 1, correct: 2 } });
  });

  it('should accept an alternative move and grade its own card', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [['e2e4'], ['d2d4']]);
    const app = practiceApp(db);

    await post(app, '/sessions', {});
    const response = await post(app, '/sessions/id-1/answers', { uci: 'd2d4' });

    expect(response).toEqual({
      status: 200,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1, correct: 1, lastResult: 'correct' },
    });
    expect((await createSqliteSrsCardRepository(db).listAll()).map(({ moveId }) => moveId)).toEqual(['white:d2d4']);
    expect(await createSqliteReviewLogRepository(db).list()).toEqual([log('white:d2d4', 'correct')]);
  });

  it('should move on without logging when the prompted move was deleted and a wrong move is played', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [['e2e4'], ['d2d4']]);
    const app = practiceApp(db);
    await post(app, '/sessions', {});
    await createSqliteRepertoireMoveRepository(db).delete(['white:e2e4']);

    const response = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });

    expect(response).toEqual({ status: 200, body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1 } });
    expect(await createSqliteReviewLogRepository(db).list()).toEqual([]);
  });

  it('should finish the session when every own move at the prompt was deleted', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [['e2e4']]);
    const app = practiceApp(db);
    await post(app, '/sessions', {});
    await createSqliteRepertoireMoveRepository(db).delete(['white:e2e4']);

    const response = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });

    expect(response).toMatchObject({ status: 200, body: { status: 'done', wrong: 0 } });
  });

  it('should grade and count a move once when the same answer is posted twice at the same time', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [['e2e4', 'e7e5', 'g1f3']]);
    const app = practiceApp(db);
    await post(app, '/sessions', {});

    await Promise.all([
      post(app, '/sessions/id-1/answers', { uci: 'e2e4' }),
      post(app, '/sessions/id-1/answers', { uci: 'e2e4' }),
    ]);

    expect({
      cards: (await createSqliteSrsCardRepository(db).listAll()).map(({ moveId }) => moveId),
      logs: await createSqliteReviewLogRepository(db).list(),
      activity: await createSqliteDailyActivityRepository(db).list(),
    }).toEqual({
      cards: ['white:e2e4'],
      logs: [log('white:e2e4', 'correct'), log('white:e2e4 e7e5 g1f3', 'wrong')],
      activity: [{ date: '2026-11-30', movesPracticed: 1 }],
    });
  });

  it('should prompt every own move of a complete line', async () => {
    const db = await testDatabase();
    const line = ONBOARDING.slice(0, 5);
    await seedRepertoire(db, 'white', 'white', [line]);
    const cards = createSqliteSrsCardRepository(db);
    await cards.save(dueLater(onboardingId(1), 5));
    await cards.save(dueLater(onboardingId(3), 5));
    const app = practiceApp(db);

    const started = await post(app, '/sessions', { mode: 'lines-every-time' });
    const afterE4 = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
    const afterNf3 = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });
    const done = await post(app, '/sessions/id-1/answers', { uci: 'f1c4' });

    const step = { ...emptyStep('id-1'), mode: 'lines-every-time', repertoireId: 'white', dueRemaining: 1 };
    expect(started).toEqual({ status: 201, body: step });
    expect(afterE4).toEqual({
      status: 200,
      body: { ...step, line: line.slice(0, 2), correct: 1, lastResult: 'correct' },
    });
    expect(afterNf3).toEqual({
      status: 200,
      body: { ...step, line: line.slice(0, 4), correct: 2, lastResult: 'correct' },
    });
    expect(done).toEqual({
      status: 200,
      body: {
        ...step,
        status: 'done',
        line,
        dueRemaining: 0,
        correct: 3,
        lastResult: 'correct',
        summary: {
          practiced: 3,
          correct: 3,
          accuracy: 1,
          mastery: expect.closeTo(0.0769, 3),
          nextDueAt: '2026-12-03T18:00:00.000Z',
        },
      },
    });
    expect(await createSqliteDailyActivityRepository(db).list()).toEqual([{ date: '2026-11-30', movesPracticed: 3 }]);
  });

  it('should auto-play moves already answered in once-per-session mode', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [
      ['e2e4', 'e7e5', 'g1f3'],
      ['e2e4', 'c7c5', 'g1f3'],
    ]);
    const app = practiceApp(db);

    await post(app, '/sessions', { mode: 'lines-once-per-session' });
    const afterE4 = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
    const nextLine = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });

    const step = { ...emptyStep('id-1'), mode: 'lines-once-per-session', repertoireId: 'white', lastResult: 'correct' };
    expect(afterE4).toEqual({ status: 200, body: { ...step, line: ['e2e4', 'e7e5'], dueRemaining: 2, correct: 1 } });
    expect(nextLine).toEqual({ status: 200, body: { ...step, line: ['e2e4', 'c7c5'], dueRemaining: 1, correct: 2 } });
  });

  it('should practice every repertoire when none is given', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [['e2e4']]);
    await seedRepertoire(db, 'black', 'black', [['e2e4', 'e7e5']]);
    const app = practiceApp(db);

    const started = await post(app, '/sessions', {});
    const jumped = await post(app, '/sessions/id-1/answers', { uci: 'e7e5' });

    expect(started).toEqual({
      status: 201,
      body: { ...emptyStep('id-1'), repertoireId: 'black', side: 'black', line: ['e2e4'], dueRemaining: 2 },
    });
    expect(jumped).toEqual({
      status: 200,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1, correct: 1, lastResult: 'correct' },
    });
  });

  it('should stop re-asking a card after two retries', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [['e2e4']]);
    const app = practiceApp(db);
    await post(app, '/sessions', {});

    const statuses: string[] = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      await post(app, '/sessions/id-1/hint');
      await post(app, '/sessions/id-1/hint');
      const step = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
      statuses.push((step.body as { status: string }).status);
    }

    expect(statuses).toEqual(['prompt', 'prompt', 'done']);
  });

  it('should resume the current step', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [ONBOARDING]);
    const app = practiceApp(db);
    await post(app, '/sessions', {});
    const answered = await post(app, '/sessions/id-1/answers', { uci: 'b1c3' });

    const response = await get(app, '/sessions/id-1');

    expect(response).toEqual({ status: 200, body: answered.body });
  });

  it('should fail to answer a finished session', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [['e2e4']]);
    const app = practiceApp(db);
    await post(app, '/sessions', {});
    await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });

    const answer = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
    const hint = await post(app, '/sessions/id-1/hint');

    const error = { error: 'Practice session id-1 is finished' };
    expect([answer, hint]).toEqual([
      { status: 409, body: error },
      { status: 409, body: error },
    ]);
  });

  it('should fail to answer an unknown session', async () => {
    const app = practiceApp(await testDatabase());

    const answer = await post(app, '/sessions/nope/answers', { uci: 'e2e4' });
    const current = await get(app, '/sessions/nope');

    const error = { error: 'Practice session nope not found' };
    expect([answer, current]).toEqual([
      { status: 404, body: error },
      { status: 404, body: error },
    ]);
  });

  it('should fail to start with an unknown repertoire', async () => {
    const app = practiceApp(await testDatabase());

    const response = await post(app, '/sessions', { repertoireId: 'nope' });

    expect(response).toEqual({ status: 404, body: { error: 'Repertoire nope not found' } });
  });

  it('should fail to read a session with an invalid id', async () => {
    const app = practiceApp(await openDatabaseUnmigrated());

    const response = await app.request(`/sessions/${'x'.repeat(65)}`);

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Too big: expected string to have <=64 characters' },
    });
  });

  it('should fail to answer with an invalid move', async () => {
    const app = practiceApp(await testDatabase());

    const response = await app.request('/sessions/id-1/answers', {
      method: 'POST',
      body: JSON.stringify({ uci: 'castle' }),
      headers: { 'content-type': 'application/json' },
    });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid UCI move' },
    });
  });

  it('should report the practice overview', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [ONBOARDING]);
    const cards = createSqliteSrsCardRepository(db);
    await cards.save(dueLater(onboardingId(1), 2));
    await cards.save(dueLater(onboardingId(3), -1));
    const activity = createSqliteDailyActivityRepository(db);
    await activity.save({ date: '2026-11-27', movesPracticed: 2 });
    await activity.save({ date: '2026-11-29', movesPracticed: 5 });
    await activity.save({ date: '2026-11-30', movesPracticed: 3 });
    const app = practiceApp(db);

    const response = await get(app, '/overview');

    expect(response).toEqual({
      status: 200,
      body: { dueCount: 3, practicedToday: 3, dailyGoal: 10, streak: 2, nextDueAt: '2026-11-29T18:00:00.000Z' },
    });
  });

  it('should reset all learning', async () => {
    const db = await testDatabase();
    await seedRepertoire(db, 'white', 'white', [ONBOARDING]);
    const cards = createSqliteSrsCardRepository(db);
    const logs = createSqliteReviewLogRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const activity = createSqliteDailyActivityRepository(db);
    await cards.save(dueLater(onboardingId(1), 2));
    await logs.insert(log(onboardingId(1), 'correct'));
    await sessions.insert(createPracticeSession(PracticeSessionId.parse('id-1'), practiceState(), new Date(NOW)));
    await activity.save({ date: '2026-11-30', movesPracticed: 1 });
    const app = practiceApp(db);

    const response = await post(app, '/reset');

    expect(response).toEqual({ status: 204, body: undefined });
    expect({
      cards: await cards.listAll(),
      logs: await logs.list(),
      session: await sessions.findById('id-1'),
      activity: await activity.list(),
    }).toEqual({ cards: [], logs: [], session: undefined, activity: [{ date: '2026-11-30', movesPracticed: 1 }] });
  });
});

interface Response {
  status: number;
  body: unknown;
}

function practiceApp(
  db: Database,
  options: { clock?: Clock; explorer?: ExplorerClient; openingBook?: OpeningBook; random?: RandomSource } = {},
) {
  const clock = options.clock ?? fixedClock(NOW);
  const openingBook = options.openingBook ?? fakeOpeningBook();
  const random = options.random ?? (() => 0);
  const settings = createSqliteSettingsRepository(db);
  const sessions = createSqlitePracticeSessionRepository(db);
  const cards = createSqliteSrsCardRepository(db);
  const logs = createSqliteReviewLogRepository(db);
  const activity = createSqliteDailyActivityRepository(db);
  const scopes = createPracticeScopeLoader({
    repertoires: createSqliteRepertoireRepository(db),
    moves: createSqliteRepertoireMoveRepository(db),
    cards,
    settings,
    explorer: options.explorer ?? fakeExplorerClient(),
  });
  return practiceRouter({
    starter: createPracticeSessionStarter({
      scopes,
      sessions,
      activity,
      settings,
      openingBook,
      clock,
      ids: sequentialIds(),
      random,
    }),
    answerer: createPracticeAnswerer({
      scopes,
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook,
      clock,
      random,
    }),
    hinter: createPracticeHinter({ scopes, sessions, notes: createSqliteNoteRepository(db), openingBook }),
    reader: createPracticeSessionReader({ sessions, openingBook }),
    overview: createPracticeOverviewReader({ scopes, activity, settings, clock }),
    resetter: createPracticeResetter({ cards, logs, sessions }),
  });
}

async function post(app: ReturnType<typeof practiceApp>, path: string, body?: unknown): Promise<Response> {
  const response = await app.request(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
  });
  return { status: response.status, body: response.status === 204 ? undefined : await response.json() };
}

async function get(app: ReturnType<typeof practiceApp>, path: string): Promise<Response> {
  const response = await app.request(path);
  return { status: response.status, body: await response.json() };
}

function emptyStep(sessionId: string): PracticeStep {
  return {
    sessionId,
    status: 'prompt',
    mode: 'individual',
    repertoireId: undefined,
    side: 'white',
    line: [],
    dueRemaining: 0,
    correct: 0,
    wrong: 0,
    hintLevel: 0,
  };
}

/** Seeds a repertoire with its lines; move ids are `<repertoireId>:<uci path>`. */
async function seedRepertoire(
  db: Database,
  id: string,
  side: Side,
  lines: readonly string[][],
): Promise<RepertoireMove[]> {
  await createSqliteRepertoireRepository(db).insert({
    id: id as RepertoireId,
    name: RepertoireName.parse(`${side} openings`),
    side,
    createdAt: NOW,
  });
  const moves = lines
    .flatMap((line) =>
      (playLine(line as Uci[]) ?? []).map((played, index): RepertoireMove => ({
        id: RepertoireMoveId.parse(`${id}:${line.slice(0, index + 1).join(' ')}`),
        repertoireId: id as RepertoireId,
        epd: played.epdBefore,
        uci: played.uci,
        san: played.san,
        epdAfter: played.epdAfter,
        mine: played.side === side,
        source: 'manual',
        disabled: false,
        createdAt: NOW,
      })),
    )
    .filter((move, index, all) => all.findIndex((other) => other.epd === move.epd && other.uci === move.uci) === index);
  await createSqliteRepertoireMoveRepository(db).insert(moves);
  return moves;
}

function onboardingId(plies: number): string {
  return `white:${ONBOARDING.slice(0, plies).join(' ')}`;
}

function epdAt(line: readonly string[]): Epd {
  return epdAfterLine(line as Uci[]) as Epd;
}

function log(moveId: string, outcome: ReviewOutcome, sessionId = 'id-1', reviewedAt = NOW): ReviewLog {
  return { moveId: RepertoireMoveId.parse(moveId), sessionId: PracticeSessionId.parse(sessionId), outcome, reviewedAt };
}

function explorerPosition(moves: Record<string, number>): ExplorerPosition {
  const entries = Object.entries(moves);
  const total = entries.reduce((sum, [, games]) => sum + games, 0);
  return {
    results: { white: total, draws: 0, black: 0 },
    moves: entries.map(([uci, games]) => ({
      uci: uci as Uci,
      san: uci as never,
      results: { white: games, draws: 0, black: 0 },
    })),
    topGames: [],
  };
}

function dueLater(moveId: string, days: number): SrsCard {
  const reviewed = reviewSrsCard(newSrsCard(RepertoireMoveId.parse(moveId), new Date(NOW)), 'good', new Date(NOW));
  return { ...reviewed, dueAt: new Date(new Date(NOW).getTime() + days * 86_400_000).toISOString() };
}

function practiceState(): PracticeState {
  return {
    mode: 'individual',
    board: { side: 'white', line: [] },
    pending: [],
    gradedMoveIds: [],
    cleanMoveIds: [],
    correctMoveIds: [],
    retriedMoveIds: [],
    correct: 0,
    wrong: 0,
  };
}
