import type { PracticeOverview } from '@chessbook/domain/practice/practice-overview';
import { dayOf, streak } from '../practice/daily-activity';
import { buildQueue, nextDueAt } from '../practice/practice-engine';
import type { DailyActivityRepository } from '../../infrastructure/repositories/sqlite-daily-activity-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { PracticeScopeLoader } from './practice-scope-loader';

export interface PracticeOverviewReader {
  /** Home counters: moves due across every repertoire, today's progress towards the daily goal, streak. */
  overview(): Promise<PracticeOverview>;
}

export function createPracticeOverviewReader(deps: {
  readonly scopes: PracticeScopeLoader;
  readonly activity: DailyActivityRepository;
  readonly settings: SettingsRepository;
  readonly clock: Clock;
}): PracticeOverviewReader {
  return {
    overview: async () => {
      const scope = (await deps.scopes.load(undefined)).unwrap();
      const now = deps.clock.now();
      const activities = await deps.activity.list();
      return {
        dueCount: buildQueue(scope.graphs, scope.cards, now, undefined).length,
        practicedToday: activities.find(({ date }) => date === dayOf(now))?.movesPracticed ?? 0,
        dailyGoal: settingsOrDefaults(await deps.settings.get()).dailyGoal,
        streak: streak(activities, now),
        nextDueAt: nextDueAt(scope.graphs, scope.cards, now),
      };
    },
  };
}
