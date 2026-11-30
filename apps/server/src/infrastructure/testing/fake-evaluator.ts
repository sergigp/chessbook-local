import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { Evaluator } from '../repositories/cloud-eval-evaluator';

export function fakeEvaluator(seed: Record<string, Evaluation> = {}): Evaluator & { prefetched: string[] } {
  const evaluations = new Map(Object.entries(seed));
  const prefetched: string[] = [];
  return {
    prefetched,
    evaluate: async (epd) => evaluations.get(epd),
    prefetch: (epds) => {
      prefetched.push(...epds);
    },
    pendingCount: () => 0,
  };
}
