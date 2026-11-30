import type { Epd } from '@chessbook/domain/chess/epd';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { ExplorerLookupOptions } from './lichess-explorer-client';

/**
 * Engine evaluations, cache-first (`eval_cache`). Lichess cloud-eval API, fallback local UCI binary when
 * STOCKFISH_PATH is set. Undefined when unknown.
 */
export interface Evaluator {
  evaluate(epd: Epd, options?: ExplorerLookupOptions): Promise<Evaluation | undefined>;
  prefetch(epds: readonly Epd[]): void;
  pendingCount(): number;
}

// TODO(A2): createCloudEvalEvaluator(db, rateLimiter, token, fetch, localEngine?) implementing Evaluator.
