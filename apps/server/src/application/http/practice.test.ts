import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import type { Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine, playLine } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import type { SessionSummary } from '@chessbook/domain/practice/session-summary';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import {
  createPracticeSession,
  finishPracticeSession,
  PracticeState,
  type PracticePrompt,
  type PracticeSession,
} from '../../domain/practice/practice-session';
import type { ReviewLog, ReviewOutcome } from '../../domain/practice/review-log';
import { newSrsCard, reviewSrsCard, type SrsCard } from '../../domain/practice/srs-card';
import type { SrsGrade } from '../../domain/practice/srs-grade';
import { createPracticeAnswerer } from '../../domain/services/practice-answerer';
import { createPracticeHinter } from '../../domain/services/practice-hinter';
import { createPracticeOverviewReader } from '../../domain/services/practice-overview-reader';
import { createPracticeResetter } from '../../domain/services/practice-resetter';
import { createPracticeScopeLoader } from '../../domain/services/practice-scope-loader';
import { createPracticeSessionReader } from '../../domain/services/practice-session-reader';
import { createPracticeSessionStarter } from '../../domain/services/practice-session-starter';
import { createSqliteDailyActivityRepository } from '../../infrastructure/repositories/sqlite-daily-activity-repository';
import { createSqliteNoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import { createSqlitePracticeSessionRepository } from '../../infrastructure/repositories/sqlite-practice-session-repository';
import { createSqliteRepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteReviewLogRepository } from '../../infrastructure/repositories/sqlite-review-log-repository';
import { createSqliteSettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import { createSqliteSrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';
import { fixedClock } from '../../infrastructure/shared/clock';
import type { Database } from '../../infrastructure/shared/database';
import { sequentialIds } from '../../infrastructure/shared/id-generator';
import { openDatabaseUnmigrated } from '../../infrastructure/testing/unmigrated-database';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { fakeExplorerClient } from '../../infrastructure/testing/fake-explorer-client';
import { fakeOpeningBook } from '../../infrastructure/testing/fake-opening-book';
import { practiceRouter, type PracticeRouterDeps } from './practice';

const NOW = '2026-11-30T18:00:00.000Z';
const ONBOARDING = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3'];

describe('practice routes', () => {
  it('should start a session over the due moves of every repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const settings = createSqliteSettingsRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await repertoires.insert(repertoire('black', 'black'));
    await moves.insert(repertoireMoves('white', 'white', [['e2e4']]));
    await moves.insert(repertoireMoves('black', 'black', [['e2e4', 'e7e5']]));
    const starter = createPracticeSessionStarter({
      scopes: practiceScopes(db),
      sessions,
      activity: createSqliteDailyActivityRepository(db),
      settings,
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { starter });

    const response = await post(app, '/sessions', {});

    expect(response).toEqual({
      status: 201,
      body: { ...emptyStep('id-1'), repertoireId: 'black', side: 'black', line: ['e2e4'], dueRemaining: 2 },
    });
    expect(await sessions.findById('id-1')).toEqual(
      practiceSession(
        prompting(['black:e2e4 e7e5', 'white:e2e4'], {
          board: { repertoireId: 'black', side: 'black', line: ['e2e4'] },
        }),
      ),
    );
  });

  it('should start a finished session with the next due date if nothing is due', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const settings = createSqliteSettingsRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [ONBOARDING]));
    await cards.save(dueLater(onboardingId(1), 1));
    await cards.save(dueLater(onboardingId(3), 2));
    await cards.save(dueLater(onboardingId(5), 3));
    await cards.save(dueLater(onboardingId(7), 4));
    const starter = createPracticeSessionStarter({
      scopes: practiceScopes(db, { cards }),
      sessions,
      activity: createSqliteDailyActivityRepository(db),
      settings,
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { starter });

    const response = await post(app, '/sessions', {});

    const summary = summaryOf({ mastery: expect.closeTo(0.0769, 3), nextDueAt: '2026-12-01T18:00:00.000Z' });
    expect(response).toEqual({ status: 201, body: { ...emptyStep('id-1'), status: 'done', summary } });
    expect(await sessions.findById('id-1')).toEqual(
      finishPracticeSession(practiceSession(practiceState()), summary, new Date(NOW)),
    );
  });

  it('should cap the session at the remaining daily goal', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const settings = createSqliteSettingsRepository(db);
    const activity = createSqliteDailyActivityRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [ONBOARDING]));
    await settings.save({ ...DEFAULT_SETTINGS, dailyGoal: 3 });
    await activity.save({ date: '2026-11-30', movesPracticed: 2 });
    const starter = createPracticeSessionStarter({
      scopes: practiceScopes(db, { settings }),
      sessions,
      activity,
      settings,
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { starter });

    const response = await post(app, '/sessions', { repertoireId: 'white' });

    expect(response).toEqual({
      status: 201,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1 },
    });
    expect(await sessions.findById('id-1')).toEqual(
      practiceSession(prompting([onboardingId(1)], { repertoireId: 'white' })),
    );
  });

  it('should start a session over every due move when asked for all', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const settings = createSqliteSettingsRepository(db);
    const activity = createSqliteDailyActivityRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [ONBOARDING]));
    await activity.save({ date: '2026-11-30', movesPracticed: 10 });
    const starter = createPracticeSessionStarter({
      scopes: practiceScopes(db, { settings }),
      sessions,
      activity,
      settings,
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { starter });

    const response = await post(app, '/sessions', { all: true });

    expect(response).toEqual({
      status: 201,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 4 },
    });
    expect(await sessions.findById('id-1')).toEqual(practiceSession(prompting([1, 3, 5, 7].map(onboardingId))));
  });

  it('should start a complete-lines session planning the whole line', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const settings = createSqliteSettingsRepository(db);
    const line = ONBOARDING.slice(0, 5);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [line]));
    await cards.save(dueLater(onboardingId(1), 5));
    await cards.save(dueLater(onboardingId(3), 5));
    const starter = createPracticeSessionStarter({
      scopes: practiceScopes(db, { cards }),
      sessions,
      activity: createSqliteDailyActivityRepository(db),
      settings,
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { starter });

    const response = await post(app, '/sessions', { mode: 'lines-every-time' });

    expect(response).toEqual({
      status: 201,
      body: { ...emptyStep('id-1'), mode: 'lines-every-time', repertoireId: 'white', dueRemaining: 1 },
    });
    expect(await sessions.findById('id-1')).toEqual(
      practiceSession(
        prompting([onboardingId(5)], { mode: 'lines-every-time', prompt: prompt(onboardingId(1), { plan: line }) }),
      ),
    );
  });

  it('should fail to start with an unknown repertoire', async () => {
    const db = await testDatabase();
    const sessions = createSqlitePracticeSessionRepository(db);
    const settings = createSqliteSettingsRepository(db);
    const starter = createPracticeSessionStarter({
      scopes: practiceScopes(db),
      sessions,
      activity: createSqliteDailyActivityRepository(db),
      settings,
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { starter });

    const response = await post(app, '/sessions', { repertoireId: 'nope' });

    expect(response).toEqual({ status: 404, body: { error: 'Repertoire nope not found' } });
    expect(await sessions.findById('id-1')).toEqual(undefined);
  });

  it('should fail to start with an invalid mode', async () => {
    const db = await openDatabaseUnmigrated();
    const starter = createPracticeSessionStarter({
      scopes: practiceScopes(db),
      sessions: createSqlitePracticeSessionRepository(db),
      activity: createSqliteDailyActivityRepository(db),
      settings: createSqliteSettingsRepository(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { starter });

    const response = await post(app, '/sessions', { mode: 'sometimes' });

    expect(response).toEqual({
      status: 400,
      body: {
        error:
          'Invalid request: Invalid option: expected one of "individual"|"lines-every-time"|"lines-once-per-session"',
      },
    });
  });

  it('should practice the onboarding line with mistakes, hints and re-asked cards', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const logs = createSqliteReviewLogRepository(db);
    const activity = createSqliteDailyActivityRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [ONBOARDING]));
    await notes.save({
      repertoireId: 'white' as RepertoireId,
      epd: epdAt(ONBOARDING.slice(0, 4)),
      uci: 'f1c4' as Uci,
      text: NoteText.parse('Aim at f7'),
    });
    await sessions.insert(practiceSession(prompting([1, 3, 5, 7].map(onboardingId))));
    const openingBook = fakeOpeningBook({ [epdAt(ONBOARDING.slice(0, 5))]: { eco: 'C50', name: 'Italian Game' } });
    const scopes = practiceScopes(db, { cards });
    const answerer = createPracticeAnswerer({
      scopes,
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook,
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const hinter = createPracticeHinter({ scopes, sessions, notes, openingBook });
    const app = practiceRouterWith(db, { answerer, hinter });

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

    const step = { ...emptyStep('id-1'), repertoireId: 'white', lastResult: 'correct' };
    expect(afterE4).toEqual({
      status: 200,
      body: { ...step, line: ONBOARDING.slice(0, 2), dueRemaining: 3, correct: 1 },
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
      body: { ...step, line: ONBOARDING.slice(0, 4), dueRemaining: 3, correct: 2, wrong: 1 },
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
      },
    });
    expect(revealed).toEqual({ status: 200, body: { level: 2, openingName: 'Italian Game', uci: 'd2d3', san: 'd3' } });
    expect(afterD3).toEqual({
      status: 200,
      body: { ...step, line: ONBOARDING.slice(0, 2), dueRemaining: 2, correct: 4, wrong: 1 },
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
      },
    });
    expect(done).toEqual({
      status: 200,
      body: {
        ...step,
        status: 'done',
        line: ONBOARDING,
        openingName: 'Italian Game',
        correct: 6,
        wrong: 1,
        summary: summaryOf({
          practiced: 4,
          correct: 1,
          accuracy: 0.25,
          mastery: expect.closeTo(0.0425, 3),
          nextDueAt: '2026-12-01T18:00:00.000Z',
        }),
      },
    });
    expect(await cards.listAll()).toEqual([
      reviewed(onboardingId(1), 'good'),
      reviewed(onboardingId(3), 'hard'),
      reviewed(onboardingId(5), 'hard'),
      reviewed(onboardingId(7), 'again'),
    ]);
    expect(await logs.list()).toEqual([
      log(onboardingId(1), 'correct'),
      log(onboardingId(3), 'wrong'),
      log(onboardingId(3), 'correct'),
      log(onboardingId(5), 'hinted'),
      log(onboardingId(7), 'revealed'),
      log(onboardingId(3), 'correct'),
      log(onboardingId(7), 'correct'),
    ]);
    expect(await activity.list()).toEqual([{ date: '2026-11-30', movesPracticed: 4 }]);
  });

  it('should continue with a likely reply leading to a due move, then jump', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const lines = [
      ['e2e4', 'e7e5', 'g1f3'],
      ['e2e4', 'c7c5', 'g1f3'],
    ];
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', lines));
    await sessions.insert(practiceSession(prompting(['white:e2e4', 'white:e2e4 e7e5 g1f3', 'white:e2e4 c7c5 g1f3'])));
    const explorer = fakeExplorerClient({ lichess: { [epdAt(['e2e4'])]: explorerPosition({ e7e5: 60, c7c5: 40 }) } });
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db, { explorer }),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0.7,
    });
    const app = practiceRouterWith(db, { answerer });

    const afterE4 = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
    const afterNf3 = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });

    const step = { ...emptyStep('id-1'), repertoireId: 'white', lastResult: 'correct' };
    expect(afterE4).toEqual({ status: 200, body: { ...step, line: ['e2e4', 'c7c5'], dueRemaining: 2, correct: 1 } });
    expect(afterNf3).toEqual({ status: 200, body: { ...step, line: ['e2e4', 'e7e5'], dueRemaining: 1, correct: 2 } });
  });

  it('should accept an alternative move and grade its own card', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const logs = createSqliteReviewLogRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [['e2e4'], ['d2d4']]));
    await sessions.insert(practiceSession(prompting(['white:e2e4', 'white:d2d4'])));
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db, { cards }),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/id-1/answers', { uci: 'd2d4' });

    expect(response).toEqual({
      status: 200,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1, correct: 1, lastResult: 'correct' },
    });
    expect(await cards.listAll()).toEqual([reviewed('white:d2d4', 'good')]);
    expect(await logs.list()).toEqual([log('white:d2d4', 'correct')]);
  });

  it('should move on without logging when the prompted move was deleted and a wrong move is played', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const logs = createSqliteReviewLogRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [['d2d4']]));
    await sessions.insert(practiceSession(prompting(['white:e2e4', 'white:d2d4'])));
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });

    expect(response).toEqual({ status: 200, body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1 } });
    expect(await logs.list()).toEqual([]);
  });

  it('should finish the session when every own move at the prompt was deleted', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const logs = createSqliteReviewLogRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await sessions.insert(practiceSession(prompting(['white:e2e4'])));
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });

    expect(response).toEqual({
      status: 200,
      body: {
        ...emptyStep('id-1'),
        status: 'done',
        repertoireId: 'white',
        summary: summaryOf({ nextDueAt: undefined }),
      },
    });
    expect(await logs.list()).toEqual([]);
  });

  it('should grade and count a move once when the same answer is posted twice at the same time', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const logs = createSqliteReviewLogRepository(db);
    const activity = createSqliteDailyActivityRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [['e2e4', 'e7e5', 'g1f3']]));
    await sessions.insert(practiceSession(prompting(['white:e2e4', 'white:e2e4 e7e5 g1f3'])));
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db, { cards }),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    await Promise.all([
      post(app, '/sessions/id-1/answers', { uci: 'e2e4' }),
      post(app, '/sessions/id-1/answers', { uci: 'e2e4' }),
    ]);

    expect({ cards: await cards.listAll(), logs: await logs.list(), activity: await activity.list() }).toEqual({
      cards: [reviewed('white:e2e4', 'good')],
      logs: [log('white:e2e4', 'correct'), log('white:e2e4 e7e5 g1f3', 'wrong')],
      activity: [{ date: '2026-11-30', movesPracticed: 1 }],
    });
  });

  it('should prompt every own move of a complete line', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const activity = createSqliteDailyActivityRepository(db);
    const line = ONBOARDING.slice(0, 5);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [line]));
    await cards.save(dueLater(onboardingId(1), 5));
    await cards.save(dueLater(onboardingId(3), 5));
    await sessions.insert(
      practiceSession(
        prompting([onboardingId(5)], { mode: 'lines-every-time', prompt: prompt(onboardingId(1), { plan: line }) }),
      ),
    );
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db, { cards }),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const afterE4 = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
    const afterNf3 = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });
    const done = await post(app, '/sessions/id-1/answers', { uci: 'f1c4' });

    const step = {
      ...emptyStep('id-1'),
      mode: 'lines-every-time',
      repertoireId: 'white',
      dueRemaining: 1,
      lastResult: 'correct',
    };
    expect(afterE4).toEqual({ status: 200, body: { ...step, line: line.slice(0, 2), correct: 1 } });
    expect(afterNf3).toEqual({ status: 200, body: { ...step, line: line.slice(0, 4), correct: 2 } });
    expect(done).toEqual({
      status: 200,
      body: {
        ...step,
        status: 'done',
        line,
        dueRemaining: 0,
        correct: 3,
        summary: summaryOf({
          practiced: 3,
          correct: 3,
          accuracy: 1,
          mastery: expect.closeTo(0.0769, 3),
          nextDueAt: '2026-12-03T18:00:00.000Z',
        }),
      },
    });
    expect(await activity.list()).toEqual([{ date: '2026-11-30', movesPracticed: 3 }]);
  });

  it('should auto-play moves already answered in once-per-session mode', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const lines = [
      ['e2e4', 'e7e5', 'g1f3'],
      ['e2e4', 'c7c5', 'g1f3'],
    ];
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', lines));
    await sessions.insert(
      practiceSession(
        prompting(['white:e2e4', 'white:e2e4 e7e5 g1f3', 'white:e2e4 c7c5 g1f3'], {
          mode: 'lines-once-per-session',
          prompt: prompt('white:e2e4', { plan: lines[0] }),
        }),
      ),
    );
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const afterE4 = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });
    const nextLine = await post(app, '/sessions/id-1/answers', { uci: 'g1f3' });

    const step = { ...emptyStep('id-1'), mode: 'lines-once-per-session', repertoireId: 'white', lastResult: 'correct' };
    expect(afterE4).toEqual({ status: 200, body: { ...step, line: ['e2e4', 'e7e5'], dueRemaining: 2, correct: 1 } });
    expect(nextLine).toEqual({ status: 200, body: { ...step, line: ['e2e4', 'c7c5'], dueRemaining: 1, correct: 2 } });
  });

  it('should jump to the next repertoire after the last due move of one', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await repertoires.insert(repertoire('black', 'black'));
    await moves.insert(repertoireMoves('white', 'white', [['e2e4']]));
    await moves.insert(repertoireMoves('black', 'black', [['e2e4', 'e7e5']]));
    await sessions.insert(
      practiceSession(
        prompting(['black:e2e4 e7e5', 'white:e2e4'], {
          board: { repertoireId: 'black', side: 'black', line: ['e2e4'] },
        }),
      ),
    );
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/id-1/answers', { uci: 'e7e5' });

    expect(response).toEqual({
      status: 200,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1, correct: 1, lastResult: 'correct' },
    });
  });

  it('should re-ask a revealed card at the end of the session', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [['e2e4']]));
    await sessions.insert(
      practiceSession(
        prompting(['white:e2e4'], {
          prompt: prompt('white:e2e4', { hintLevel: 2 }),
          retriedMoveIds: ['white:e2e4'],
          gradedMoveIds: ['white:e2e4'],
          correctMoveIds: ['white:e2e4'],
          correct: 1,
        }),
      ),
    );
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });

    expect(response).toEqual({
      status: 200,
      body: { ...emptyStep('id-1'), repertoireId: 'white', dueRemaining: 1, correct: 2, lastResult: 'correct' },
    });
  });

  it('should stop re-asking a card after two retries', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [['e2e4']]));
    await sessions.insert(
      practiceSession(
        prompting(['white:e2e4'], {
          prompt: prompt('white:e2e4', { hintLevel: 2 }),
          retriedMoveIds: ['white:e2e4', 'white:e2e4'],
          gradedMoveIds: ['white:e2e4'],
          correctMoveIds: ['white:e2e4'],
          correct: 2,
        }),
      ),
    );
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });

    expect(response).toEqual({
      status: 200,
      body: {
        ...emptyStep('id-1'),
        status: 'done',
        repertoireId: 'white',
        line: ['e2e4'],
        correct: 3,
        lastResult: 'correct',
        summary: summaryOf({ practiced: 1, mastery: 0, nextDueAt: NOW }),
      },
    });
  });

  it('should fail to answer a finished session', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const finished = finishPracticeSession(practiceSession(practiceState()), summaryOf({}), new Date(NOW));
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [['e2e4']]));
    await sessions.insert(finished);
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/id-1/answers', { uci: 'e2e4' });

    expect(response).toEqual({ status: 409, body: { error: 'Practice session id-1 is finished' } });
    expect(await sessions.findById('id-1')).toEqual(finished);
  });

  it('should fail to answer an unknown session', async () => {
    const db = await testDatabase();
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions: createSqlitePracticeSessionRepository(db),
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/nope/answers', { uci: 'e2e4' });

    expect(response).toEqual({ status: 404, body: { error: 'Practice session nope not found' } });
  });

  it('should fail to answer with an invalid move', async () => {
    const db = await openDatabaseUnmigrated();
    const answerer = createPracticeAnswerer({
      scopes: practiceScopes(db),
      sessions: createSqlitePracticeSessionRepository(db),
      transactor: createSqliteTransactor(db),
      openingBook: fakeOpeningBook(),
      clock: fixedClock(NOW),
      random: () => 0,
    });
    const app = practiceRouterWith(db, { answerer });

    const response = await post(app, '/sessions/id-1/answers', { uci: 'castle' });

    expect(response).toEqual({ status: 400, body: { error: 'Invalid request: Invalid UCI move' } });
  });

  it('should fail to hint a finished session', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const finished = finishPracticeSession(practiceSession(practiceState()), summaryOf({}), new Date(NOW));
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [['e2e4']]));
    await sessions.insert(finished);
    const hinter = createPracticeHinter({
      scopes: practiceScopes(db),
      sessions,
      notes: createSqliteNoteRepository(db),
      openingBook: fakeOpeningBook(),
    });
    const app = practiceRouterWith(db, { hinter });

    const response = await post(app, '/sessions/id-1/hint');

    expect(response).toEqual({ status: 409, body: { error: 'Practice session id-1 is finished' } });
    expect(await sessions.findById('id-1')).toEqual(finished);
  });

  it('should fail to hint a session with an invalid id', async () => {
    const db = await openDatabaseUnmigrated();
    const hinter = createPracticeHinter({
      scopes: practiceScopes(db),
      sessions: createSqlitePracticeSessionRepository(db),
      notes: createSqliteNoteRepository(db),
      openingBook: fakeOpeningBook(),
    });
    const app = practiceRouterWith(db, { hinter });

    const response = await post(app, `/sessions/${'x'.repeat(65)}/hint`);

    expect(response).toEqual({
      status: 400,
      body: { error: 'Invalid request: Too big: expected string to have <=64 characters' },
    });
  });

  it('should resume the current step', async () => {
    const db = await testDatabase();
    const sessions = createSqlitePracticeSessionRepository(db);
    await sessions.insert(
      practiceSession(
        prompting([1, 3, 5, 7].map(onboardingId), {
          prompt: prompt(onboardingId(1), { wrongAttempts: 1 }),
          wrong: 1,
          lastResult: 'wrong',
          wrongUci: 'b1c3',
        }),
      ),
    );
    const reader = createPracticeSessionReader({ sessions, openingBook: fakeOpeningBook() });
    const app = practiceRouterWith(db, { reader });

    const response = await get(app, '/sessions/id-1');

    expect(response).toEqual({
      status: 200,
      body: {
        ...emptyStep('id-1'),
        repertoireId: 'white',
        dueRemaining: 4,
        wrong: 1,
        lastResult: 'wrong',
        wrongUci: 'b1c3',
      },
    });
  });

  it('should read a finished session with its summary', async () => {
    const db = await testDatabase();
    const sessions = createSqlitePracticeSessionRepository(db);
    const summary = summaryOf({ mastery: 0.5, nextDueAt: '2026-12-01T18:00:00.000Z' });
    await sessions.insert(finishPracticeSession(practiceSession(practiceState()), summary, new Date(NOW)));
    const reader = createPracticeSessionReader({ sessions, openingBook: fakeOpeningBook() });
    const app = practiceRouterWith(db, { reader });

    const response = await get(app, '/sessions/id-1');

    expect(response).toEqual({ status: 200, body: { ...emptyStep('id-1'), status: 'done', summary } });
  });

  it('should fail to read an unknown session', async () => {
    const db = await testDatabase();
    const reader = createPracticeSessionReader({
      sessions: createSqlitePracticeSessionRepository(db),
      openingBook: fakeOpeningBook(),
    });
    const app = practiceRouterWith(db, { reader });

    const response = await get(app, '/sessions/nope');

    expect(response).toEqual({ status: 404, body: { error: 'Practice session nope not found' } });
  });

  it('should fail to read a session with an invalid id', async () => {
    const db = await openDatabaseUnmigrated();
    const reader = createPracticeSessionReader({
      sessions: createSqlitePracticeSessionRepository(db),
      openingBook: fakeOpeningBook(),
    });
    const app = practiceRouterWith(db, { reader });

    const response = await get(app, `/sessions/${'x'.repeat(65)}`);

    expect(response).toEqual({
      status: 400,
      body: { error: 'Invalid request: Too big: expected string to have <=64 characters' },
    });
  });

  it('should report the practice overview', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const activity = createSqliteDailyActivityRepository(db);
    const settings = createSqliteSettingsRepository(db);
    await repertoires.insert(repertoire('white', 'white'));
    await moves.insert(repertoireMoves('white', 'white', [ONBOARDING]));
    await cards.save(dueLater(onboardingId(1), 2));
    await cards.save(dueLater(onboardingId(3), -1));
    await activity.save({ date: '2026-11-27', movesPracticed: 2 });
    await activity.save({ date: '2026-11-29', movesPracticed: 5 });
    await activity.save({ date: '2026-11-30', movesPracticed: 3 });
    const overview = createPracticeOverviewReader({
      scopes: practiceScopes(db, { cards, settings }),
      activity,
      settings,
      clock: fixedClock(NOW),
    });
    const app = practiceRouterWith(db, { overview });

    const response = await get(app, '/overview');

    expect(response).toEqual({
      status: 200,
      body: { dueCount: 3, practicedToday: 3, dailyGoal: 10, streak: 2, nextDueAt: '2026-11-29T18:00:00.000Z' },
    });
  });

  it('should reset all learning', async () => {
    const db = await testDatabase();
    const cards = createSqliteSrsCardRepository(db);
    const logs = createSqliteReviewLogRepository(db);
    const sessions = createSqlitePracticeSessionRepository(db);
    const activity = createSqliteDailyActivityRepository(db);
    await createSqliteRepertoireRepository(db).insert(repertoire('white', 'white'));
    await createSqliteRepertoireMoveRepository(db).insert(repertoireMoves('white', 'white', [['e2e4']]));
    await cards.save(dueLater('white:e2e4', 2));
    await logs.insert(log('white:e2e4', 'correct'));
    await sessions.insert(practiceSession(practiceState()));
    await activity.save({ date: '2026-11-30', movesPracticed: 1 });
    const resetter = createPracticeResetter({ cards, logs, sessions });
    const app = practiceRouterWith(db, { resetter });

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

type PracticeApp = ReturnType<typeof practiceRouter>;

interface Response {
  status: number;
  body: unknown;
}

/** The practice router with the services the test builds; the services of the other routes are filled in. */
function practiceRouterWith(db: Database, services: Partial<PracticeRouterDeps>): PracticeApp {
  const sessions = createSqlitePracticeSessionRepository(db);
  const cards = createSqliteSrsCardRepository(db);
  const settings = createSqliteSettingsRepository(db);
  const activity = createSqliteDailyActivityRepository(db);
  const scopes = practiceScopes(db);
  const openingBook = fakeOpeningBook();
  const clock = fixedClock(NOW);
  return practiceRouter({
    starter: createPracticeSessionStarter({
      scopes,
      sessions,
      activity,
      settings,
      openingBook,
      clock,
      ids: sequentialIds(),
      random: () => 0,
    }),
    answerer: createPracticeAnswerer({
      scopes,
      sessions,
      transactor: createSqliteTransactor(db),
      openingBook,
      clock,
      random: () => 0,
    }),
    hinter: createPracticeHinter({ scopes, sessions, notes: createSqliteNoteRepository(db), openingBook }),
    reader: createPracticeSessionReader({ sessions, openingBook }),
    overview: createPracticeOverviewReader({ scopes, activity, settings, clock }),
    resetter: createPracticeResetter({ cards, logs: createSqliteReviewLogRepository(db), sessions }),
    ...services,
  });
}

/** The scope loader over the database; pass the repositories the test seeds or asserts and the fakes it needs. */
function practiceScopes(db: Database, ports: Partial<Parameters<typeof createPracticeScopeLoader>[0]> = {}) {
  return createPracticeScopeLoader({
    repertoires: createSqliteRepertoireRepository(db),
    moves: createSqliteRepertoireMoveRepository(db),
    cards: createSqliteSrsCardRepository(db),
    settings: createSqliteSettingsRepository(db),
    explorer: fakeExplorerClient(),
    ...ports,
  });
}

async function post(app: PracticeApp, path: string, body?: unknown): Promise<Response> {
  const response = await app.request(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
  });
  return { status: response.status, body: response.status === 204 ? undefined : await response.json() };
}

async function get(app: PracticeApp, path: string): Promise<Response> {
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

function summaryOf(overrides: Partial<SessionSummary>): SessionSummary {
  return { practiced: 0, correct: 0, accuracy: 0, mastery: 0, nextDueAt: NOW, ...overrides };
}

function practiceSession(state: PracticeState): PracticeSession {
  return createPracticeSession(PracticeSessionId.parse('id-1'), state, new Date(NOW));
}

/** A session state with nothing to practice. */
function practiceState(overrides: Partial<z.input<typeof PracticeState>> = {}): PracticeState {
  return PracticeState.parse({
    mode: 'individual',
    board: { side: 'white', line: [] },
    pending: [],
    gradedMoveIds: [],
    cleanMoveIds: [],
    correctMoveIds: [],
    retriedMoveIds: [],
    correct: 0,
    wrong: 0,
    ...overrides,
  });
}

/** A session state prompting the first of `pendingIds` (`<repertoireId>:<uci path>`) from the start position. */
function prompting(
  pendingIds: readonly string[],
  overrides: Partial<z.input<typeof PracticeState>> = {},
): PracticeState {
  const repertoireOf = (moveId: string) => moveId.slice(0, moveId.indexOf(':'));
  return practiceState({
    board: { repertoireId: repertoireOf(pendingIds[0]!), side: 'white', line: [] },
    pending: pendingIds.map((moveId) => ({ moveId, repertoireId: repertoireOf(moveId), retry: false })),
    prompt: prompt(pendingIds[0]!),
    ...overrides,
  });
}

function prompt(
  moveId: string,
  overrides: Partial<z.input<typeof PracticePrompt>> = {},
): z.input<typeof PracticePrompt> {
  return { moveId, wrongAttempts: 0, hintLevel: 0, plan: [], ...overrides };
}

function repertoire(id: string, side: Side): Repertoire {
  return { id: id as RepertoireId, name: RepertoireName.parse(`${side} openings`), side, createdAt: NOW };
}

/** The moves of `lines`; ids are `<repertoireId>:<uci path>`. */
function repertoireMoves(id: string, side: Side, lines: readonly string[][]): RepertoireMove[] {
  return lines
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
}

function onboardingId(plies: number): string {
  return `white:${ONBOARDING.slice(0, plies).join(' ')}`;
}

function epdAt(line: readonly string[]): Epd {
  return epdAfterLine(line as Uci[]) as Epd;
}

function log(moveId: string, outcome: ReviewOutcome): ReviewLog {
  return {
    moveId: RepertoireMoveId.parse(moveId),
    sessionId: PracticeSessionId.parse('id-1'),
    outcome,
    reviewedAt: NOW,
  };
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

function reviewed(moveId: string, grade: SrsGrade): SrsCard {
  return reviewSrsCard(newSrsCard(RepertoireMoveId.parse(moveId), new Date(NOW)), grade, new Date(NOW));
}

function dueLater(moveId: string, days: number): SrsCard {
  return { ...reviewed(moveId, 'good'), dueAt: new Date(new Date(NOW).getTime() + days * 86_400_000).toISOString() };
}
