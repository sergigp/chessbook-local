import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Plan } from '@chessbook/domain/explorer/plan';
import { totalGames } from '@chessbook/domain/explorer/results';
import type { IllegalLine } from '../repertoire/errors';
import type { ExplorerClient, ExplorerLookupOptions } from '../../infrastructure/repositories/lichess-explorer-client';
import { walkLine } from '../explorer/line-walk';
import { derivePlans, mostPlayedMove, type PlanStep } from '../explorer/plan-derivation';
import type { TimeBudget } from '../../infrastructure/shared/time-budget';

export interface PlanFinderDeps {
  readonly explorer: ExplorerClient;
  /** How long a request waits for the network before answering with what is cached. */
  readonly budget: TimeBudget;
}

export interface PlansAnswer {
  readonly plans: Plan[];
  /** the network budget ran out: plans come from the cached part of the line while the rest keeps loading */
  readonly pending: boolean;
}

export const PLAN_LINE_PLIES = 12;

/** The masters line stops where fewer games than this were played. */
const MIN_LINE_GAMES = 10;

export interface PlanFinder {
  /**
   * Typical plans of `side` from the position reached by `line` (PLAN §5.4), derived from the most played masters line
   * (12 plies). Missing masters data is fetched within the network budget; past it the plans come from what is cached
   * while the rest of the line keeps loading, and the answer is `pending`.
   */
  find(line: Line, side: Side): Promise<Result<PlansAnswer, IllegalLine>>;
}

export function createPlanFinder(deps: PlanFinderDeps): PlanFinder {
  return {
    find: (line, side) =>
      Result.gen(async function* () {
        const walked = yield* walkLine(line);
        const fetched = await deps.budget.within(followMainLine(deps.explorer, walked.epd, {}));
        const steps = fetched ?? (await followMainLine(deps.explorer, walked.epd, { cacheOnly: true }));
        return Result.ok({ plans: derivePlans(steps, side), pending: fetched === undefined });
      }),
  };
}

async function followMainLine(
  explorer: ExplorerClient,
  from: Epd,
  options: ExplorerLookupOptions,
  steps: readonly PlanStep[] = [],
): Promise<PlanStep[]> {
  if (steps.length >= PLAN_LINE_PLIES) return [...steps];
  const position = await explorer.masters(from, options);
  if (!position || totalGames(position.results) < MIN_LINE_GAMES) return [...steps];
  const top = mostPlayedMove(position);
  const next = top && playUci(from, top)?.epdAfter;
  const followed = [...steps, { epd: from, position }];
  return next ? followMainLine(explorer, next, options, followed) : followed;
}
