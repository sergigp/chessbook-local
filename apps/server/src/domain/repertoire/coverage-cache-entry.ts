import { z } from 'zod';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { RepertoireAnalysis } from './repertoire-analysis';

/** Memoised complete analysis of a repertoire, valid while its `analysisVersion` is unchanged. */
export const CoverageCacheEntry = z.object({
  repertoireId: RepertoireId,
  version: z.string(),
  analysis: RepertoireAnalysis,
  computedAt: z.iso.datetime(),
});
export type CoverageCacheEntry = z.infer<typeof CoverageCacheEntry>;
