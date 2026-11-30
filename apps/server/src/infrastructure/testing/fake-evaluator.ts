import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { Evaluator } from '../repositories/cloud-eval-evaluator';

/** In-memory evaluator seeded by EPD. Prefetched positions without an evaluation stay pending. */
export function fakeEvaluator(
  seed: Record<string, Evaluation> = {},
): Evaluator & { prefetched: string[]; evaluations: Map<string, Evaluation> } {
  const evaluations = new Map(Object.entries(seed));
  const prefetched: string[] = [];
  const isPending = (epd: string) => prefetched.includes(epd) && !evaluations.has(epd);
  return {
    prefetched,
    evaluations,
    evaluate: async (epd) => evaluations.get(epd),
    save: async (epd, evaluation) => {
      evaluations.set(epd, evaluation);
    },
    prefetch: (epds) => {
      prefetched.push(...epds.filter((epd) => !prefetched.includes(epd)));
    },
    isPending,
    pendingCount: () => prefetched.filter(isPending).length,
  };
}
