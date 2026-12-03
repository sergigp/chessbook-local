import { Result } from 'better-result';
import type { RepertoireNotFound } from '../repertoire/errors';
import type { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { selectTrimmable } from '../repertoire/trim-selection';
import type { Transactor } from '../../infrastructure/shared/transactor';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { CoverageCalculator } from './coverage-calculator';
import { findRepertoire } from '../repertoire/repertoire-lookup';
import { removeMoves } from '../repertoire/move-removal';

export interface Trimmer {
  /** Removes non-manual subtrees below threshold/2 (plus orphans); a dry run only counts them. */
  trim(id: RepertoireId, dryRun: boolean): Promise<Result<RepertoireDelta, RepertoireNotFound>>;
}

export function createTrimmer(deps: {
  readonly repertoires: RepertoireRepository;
  readonly transactor: Transactor;
  readonly coverage: CoverageCalculator;
}): Trimmer {
  return {
    trim: (id, dryRun) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const { graph, analysis, threshold } = await deps.coverage.analyse(repertoire);
        const removed = selectTrimmable(graph, analysis, threshold);
        if (!dryRun) await deps.transactor.run((scope) => removeMoves(scope, removed));
        return Result.ok({ added: 0, removed: removed.length });
      }),
  };
}
