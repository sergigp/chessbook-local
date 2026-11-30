import { Result } from 'better-result';
import { RepertoireNotFound } from '@chessbook/domain/repertoire/errors';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';

/** Lookup-or-fail shared by the repertoire use cases. */
export async function findRepertoire(
  repository: RepertoireRepository,
  id: RepertoireId,
): Promise<Result<Repertoire, RepertoireNotFound>> {
  const repertoire = await repository.findById(id);
  return repertoire
    ? Result.ok(repertoire)
    : Result.err(new RepertoireNotFound({ id, message: `Repertoire ${id} not found` }));
}
