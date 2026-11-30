import { Result } from 'better-result';
import type { RepertoireNotFound } from '@chessbook/domain/repertoire/errors';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { buildRepertoireTree } from '../repertoire/repertoire-tree';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { SrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { CoverageCalculator } from './coverage-calculator';
import { findRepertoire } from './repertoire-finder';

export interface TreeBuilder {
  /** Children of the start position, with incidence, mastery, due and gap markers. */
  tree(id: RepertoireId): Promise<Result<TreeNode[], RepertoireNotFound>>;
}

export function createTreeBuilder(deps: {
  readonly repertoires: RepertoireRepository;
  readonly cards: SrsCardRepository;
  readonly coverage: CoverageCalculator;
  readonly clock: Clock;
}): TreeBuilder {
  return {
    tree: (id) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const { graph, analysis } = await deps.coverage.analyse(repertoire);
        const cards = await deps.cards.listByRepertoire(id);
        return Result.ok(buildRepertoireTree(graph, analysis, cards, deps.clock.now()));
      }),
  };
}
