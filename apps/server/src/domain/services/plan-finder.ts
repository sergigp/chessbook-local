import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Plan } from '@chessbook/domain/explorer/plan';
import { totalGames } from '@chessbook/domain/explorer/results';
import type { IllegalLine } from '@chessbook/domain/repertoire/errors';
import type { ExplorerClient, ExplorerLookupOptions } from '../../infrastructure/repositories/lichess-explorer-client';
import { walkLine } from '../explorer/line-walk';
import { derivePlans, mostPlayedMove, type PlanStep } from '../explorer/plan-derivation';
import { NETWORK_BUDGET_MS, withinBudget } from '../shared/time-budget';

export interface PlanFinderDeps {
  readonly explorer: ExplorerClient;
  readonly networkBudgetMs?: number | undefined;
}

export interface PlansAnswer {
  readonly plans: Plan[];
  /** the network budget ran out: plans come from the cached part of the line while the rest keeps loading */
  readonly pending: boolean;
}

export interface PlanFinder {
  /**
   * Typical plans of `side` from the position reached by `line` (PLAN §5.4), derived from the most played masters line
   * (12 plies). Missing masters data is fetched within the network budget; past it the plans come from what is cached
   * while the rest of the line keeps loading, and the answer is `pending`.
   */
  find(line: Line, side: Side): Promise<Result<PlansAnswer, IllegalLine>>;
}

export const PLAN_LINE_PLIES = 12;
/** The masters line stops where fewer games than this were played. */
const MIN_LINE_GAMES = 10;

export function createPlanFinder(deps: PlanFinderDeps): PlanFinder {
  return {
    find: (line, side) =>
      Result.gen(async function* () {
        const walked = yield* walkLine(line);
        const fetched = await withinBudget(
          followMainLine(deps.explorer, walked.epd, {}),
          deps.networkBudgetMs ?? NETWORK_BUDGET_MS,
        );
        const steps = fetched ?? (await followMainLine(deps.explorer, walked.epd, { cacheOnly: true }));
        return Result.ok({ plans: derivePlans(steps, side), pending: fetched === undefined });
      }),
  };
}

async function followMainLine(
  explorer: ExplorerClient,
  from: Epd,
  options: ExplorerLookupOptions,
): Promise<PlanStep[]> {
  const steps: PlanStep[] = [];
  let epd: Epd | undefined = from;
  while (epd && steps.length < PLAN_LINE_PLIES) {
    const position = await explorer.masters(epd, options);
    if (!position || totalGames(position.results) < MIN_LINE_GAMES) break;
    steps.push({ epd, position });
    const top = mostPlayedMove(position);
    epd = top && playUci(epd, top)?.epdAfter;
  }
  return steps;
}
