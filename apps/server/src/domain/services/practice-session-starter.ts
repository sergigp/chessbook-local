import { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import type { RepertoireNotFound } from '../repertoire/errors';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { Result } from 'better-result';
import { dayOf } from '../practice/daily-activity';
import { buildQueue, startPractice, type RandomSource } from '../practice/practice-engine';
import { createPracticeSession } from '../practice/practice-session';
import type { DailyActivityRepository } from '../../infrastructure/repositories/sqlite-daily-activity-repository';
import type { PracticeSessionRepository } from '../../infrastructure/repositories/sqlite-practice-session-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import type { Clock } from '../../infrastructure/shared/clock';
import type { IdGenerator } from '../../infrastructure/shared/id-generator';
import type { PracticeScopeLoader } from './practice-scope-loader';
import { practiceStepOf } from '../practice/practice-step-of';
import { settle } from '../practice/session-settlement';

export interface StartPracticeRequest {
  /** undefined = every repertoire */
  readonly repertoireId?: RepertoireId | undefined;
  /** undefined = settings.practiceMode */
  readonly mode?: PracticeMode | undefined;
  /** ignore the daily-goal cap and practice every due move */
  readonly all?: boolean | undefined;
}

export interface PracticeSessionStarter {
  /**
   * Starts a session over the due moves (highest incidence first, capped at dailyGoal − practicedToday unless `all`).
   * With nothing to practice the session is created already finished: a `done` step whose summary says when the
   * next move is due.
   */
  start(request: StartPracticeRequest): Promise<Result<PracticeStep, RepertoireNotFound>>;
}

export function createPracticeSessionStarter(deps: {
  readonly scopes: PracticeScopeLoader;
  readonly sessions: PracticeSessionRepository;
  readonly activity: DailyActivityRepository;
  readonly settings: SettingsRepository;
  readonly openingBook: OpeningBook;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly random: RandomSource;
}): PracticeSessionStarter {
  return {
    start: (request) =>
      Result.gen(async function* () {
        const scope = yield* await deps.scopes.load(request.repertoireId);
        const settings = settingsOrDefaults(await deps.settings.get());
        const now = deps.clock.now();
        const limit = request.all ? undefined : await remainingGoal(deps.activity, settings.dailyGoal, now);
        const queue = buildQueue(scope.graphs, scope.cards, now, limit);
        const side = scope.repertoires[0]?.side ?? 'white';
        const mode = request.mode ?? settings.practiceMode;
        const state = startPractice(
          { mode, repertoireId: request.repertoireId, side },
          queue,
          scope.graphs,
          deps.random,
        );
        const session = settle(
          createPracticeSession(PracticeSessionId.parse(deps.ids.next()), state, now),
          state,
          scope,
          now,
        );
        await deps.sessions.insert(session);
        return Result.ok(practiceStepOf(session, deps.openingBook));
      }),
  };
}

async function remainingGoal(activity: DailyActivityRepository, dailyGoal: number, now: Date): Promise<number> {
  const today = await activity.find(dayOf(now));
  return Math.max(0, dailyGoal - (today?.movesPracticed ?? 0));
}
