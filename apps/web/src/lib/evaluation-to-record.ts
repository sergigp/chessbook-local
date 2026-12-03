import { recordableScore } from './engine-score';

/** Browser evaluations at least this deep are sent to the server cache. */
export const RECORD_DEPTH = 16;

/** Where the browser engine's search of a position stands. */
export interface EngineSearch {
  readonly thinking: boolean;
  readonly depth: number;
  readonly cp?: number | undefined;
  readonly mate?: number | undefined;
  readonly bestUci?: string | undefined;
}

/** A browser evaluation worth sending to the server cache. */
export interface RecordableEvaluation {
  readonly epd: string;
  readonly depth: number;
  readonly score: { readonly cp: number } | { readonly mate: number };
  readonly bestUci: string | undefined;
}

/**
 * The evaluation to record for a finished search: only when it reached `RECORD_DEPTH`, went deeper than the
 * evaluation the server already has (`cachedDepth`, 0 without one) and has a score.
 */
export function evaluationToRecord(
  epd: string,
  engine: EngineSearch,
  cachedDepth: number,
): RecordableEvaluation | undefined {
  if (engine.thinking || engine.depth < RECORD_DEPTH || cachedDepth >= engine.depth) return undefined;
  const score = recordableScore({
    ...(engine.cp === undefined ? {} : { cp: engine.cp }),
    ...(engine.mate === undefined ? {} : { mate: engine.mate }),
  });
  return score ? { epd, depth: engine.depth, score, bestUci: engine.bestUci } : undefined;
}
