import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireAnalysis } from './repertoire-analysis';

/** Memoised complete analysis of a repertoire, valid while its `analysisVersion` is unchanged. */
export interface CoverageCacheEntry {
  readonly repertoireId: RepertoireId;
  readonly version: string;
  readonly analysis: RepertoireAnalysis;
  readonly computedAt: string;
}
