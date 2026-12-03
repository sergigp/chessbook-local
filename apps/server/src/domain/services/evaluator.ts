import type { Epd } from '@chessbook/domain/chess/epd';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { CloudEvalClient } from '../../infrastructure/repositories/lichess-cloud-eval-client';
import type { ExplorerLookupOptions } from '../../infrastructure/repositories/lichess-explorer-client';
import type { EvaluationRepository } from '../../infrastructure/repositories/sqlite-evaluation-repository';
import type { LocalEngine } from '../../infrastructure/repositories/uci-local-engine';
import type { Clock } from '../../infrastructure/shared/clock';

/** Positions the cloud does not know are not asked again for a while. */
export const UNKNOWN_EVALUATION_TTL_MS = 30 * 60_000;

export interface EvaluatorDeps {
  readonly evaluations: EvaluationRepository;
  readonly cloud: CloudEvalClient;
  /** Fallback when the cloud does not know the position (e.g. Stockfish at STOCKFISH_PATH). */
  readonly localEngine?: LocalEngine | undefined;
  readonly clock: Clock;
  readonly log: (message: string) => void;
}

/**
 * Engine evaluations, stored first, then the Lichess cloud, then the local engine. Undefined when unknown or when the
 * cloud fails (logged once until it answers again). A cloud answer also stores the evaluation after each PV's first
 * move, so one request evaluates the main candidate moves too. A stored evaluation is only replaced by a deeper one.
 */
export interface Evaluator {
  evaluate(epd: Epd, options?: ExplorerLookupOptions): Promise<Evaluation | undefined>;
  /** Stores an evaluation, replacing the stored one. */
  save(epd: Epd, evaluation: Evaluation): Promise<void>;
  /** Low-priority background evaluations (deduplicated, skipped when stored or recently unknown). */
  prefetch(epds: readonly Epd[]): void;
  /** An evaluation of this position is queued or in flight. */
  isPending(epd: Epd): boolean;
  pendingCount(): number;
}

export function createEvaluator(deps: EvaluatorDeps): Evaluator {
  const unknownUntil = new Map<Epd, number>();
  const inflight = new Map<Epd, Promise<Evaluation | undefined>>();
  const queue: Epd[] = [];
  const queued = new Set<Epd>();
  const warnOnce = onceUntilReset(deps.log);
  const state = { draining: false };

  const recentlyUnknown = (epd: Epd) => (unknownUntil.get(epd) ?? 0) > deps.clock.now().getTime();

  const compute = async (epd: Epd): Promise<Evaluation | undefined> => {
    if (recentlyUnknown(epd)) return undefined;
    const evaluation = (await askCloud(deps, epd, warnOnce)) ?? (await deps.localEngine?.evaluate(epd));
    // A deeper evaluation (e.g. from the browser) may have been saved while this one was in flight.
    if (evaluation) return saveIfDeeper(deps.evaluations, epd, evaluation);
    unknownUntil.set(epd, deps.clock.now().getTime() + UNKNOWN_EVALUATION_TTL_MS);
    return undefined;
  };

  const computeOnce = (epd: Epd): Promise<Evaluation | undefined> => {
    const existing = inflight.get(epd);
    if (existing) return existing;
    const promise = compute(epd).finally(() => inflight.delete(epd));
    inflight.set(epd, promise);
    return promise;
  };

  const drain = async (): Promise<void> => {
    if (state.draining) return;
    state.draining = true;
    try {
      for (let epd = queue.shift(); epd; epd = queue.shift()) {
        try {
          if (!(await deps.evaluations.find(epd))) await computeOnce(epd);
        } catch (error) {
          warnOnce.warn(`evaluation prefetch failed: ${String(error)}`);
        } finally {
          queued.delete(epd);
        }
      }
    } finally {
      state.draining = false;
    }
  };

  return {
    evaluate: async (epd, options) => {
      const stored = await deps.evaluations.find(epd);
      if (stored || options?.cacheOnly) return stored;
      return computeOnce(epd);
    },
    save: (epd, evaluation) => deps.evaluations.save(epd, evaluation),
    prefetch: (epds) => {
      epds
        .filter((epd) => !queued.has(epd) && !inflight.has(epd) && !recentlyUnknown(epd))
        .forEach((epd) => {
          queued.add(epd);
          queue.push(epd);
        });
      drain().catch((error: unknown) => warnOnce.warn(`evaluation prefetch failed: ${String(error)}`));
    },
    isPending: (epd) => queued.has(epd) || inflight.has(epd),
    pendingCount: () => new Set([...queued, ...inflight.keys()]).size,
  };
}

/** The cloud's evaluation, storing the ones after each PV move; undefined (logged) when the cloud fails. */
async function askCloud(
  deps: Pick<EvaluatorDeps, 'cloud' | 'evaluations'>,
  epd: Epd,
  warnOnce: OnceUntilReset,
): Promise<Evaluation | undefined> {
  try {
    const answer = await deps.cloud.evaluate(epd);
    warnOnce.reset();
    if (!answer) return undefined;
    for (const [child, evaluation] of answer.children) await saveIfDeeper(deps.evaluations, child, evaluation);
    return answer.position;
  } catch (error) {
    warnOnce.warn(error instanceof Error ? error.message : String(error));
    return undefined;
  }
}

/** Answers the evaluation stored afterwards: the given one, or a deeper one already there. */
async function saveIfDeeper(evaluations: EvaluationRepository, epd: Epd, evaluation: Evaluation): Promise<Evaluation> {
  const current = await evaluations.find(epd);
  if (current && current.depth >= evaluation.depth) return current;
  await evaluations.save(epd, evaluation);
  return evaluation;
}

interface OnceUntilReset {
  warn(message: string): void;
  reset(): void;
}

/** Logs the first warning, then stays quiet until `reset` (the cloud answered again). */
function onceUntilReset(log: (message: string) => void): OnceUntilReset {
  const state = { warned: false };
  return {
    warn: (message) => {
      if (!state.warned) log(message);
      state.warned = true;
    },
    reset: () => {
      state.warned = false;
    },
  };
}
