import { Result } from 'better-result';
import type { RepertoireNotFound } from '@chessbook/domain/repertoire/errors';
import type { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { selectTrimmable } from '../repertoire/trim-selection';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { CoverageCalculator } from './coverage-calculator';
import { findRepertoire } from './repertoire-finder';

export interface Trimmer {
  /** Removes non-manual subtrees below threshold/2 (plus orphans); a dry run only counts them. */
  trim(id: RepertoireId, dryRun: boolean): Promise<Result<RepertoireDelta, RepertoireNotFound>>;
}

export function createTrimmer(deps: {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  readonly coverage: CoverageCalculator;
}): Trimmer {
  return {
    trim: (id, dryRun) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const { graph, analysis, threshold } = await deps.coverage.analyse(repertoire);
        const removed = selectTrimmable(graph, analysis, threshold);
        if (!dryRun) await deps.moves.delete(removed.map((move) => move.id));
        return Result.ok({ added: 0, removed: removed.length });
      }),
  };
}
