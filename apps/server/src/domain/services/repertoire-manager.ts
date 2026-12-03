import { Result } from 'better-result';
import type { Side } from '@chessbook/domain/chess/side';
import type { RepertoireNotFound } from '../repertoire/errors';
import { withCoverageThreshold, withName, type Repertoire } from '@chessbook/domain/repertoire/repertoire';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import type { CoverageThreshold } from '@chessbook/domain/settings/coverage-threshold';
import { applyFieldUpdate, type FieldUpdate } from '../shared/field-update';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { IdGenerator } from '../../infrastructure/shared/id-generator';
import { findRepertoire } from '../repertoire/repertoire-lookup';

export interface RepertoirePatch {
  readonly name?: RepertoireName | undefined;
  /** Clearing it makes the repertoire use the global setting again. */
  readonly coverageThreshold?: FieldUpdate<CoverageThreshold> | undefined;
}

export const DEFAULT_REPERTOIRES: readonly { readonly name: RepertoireName; readonly side: Side }[] = [
  { name: RepertoireName.parse('White openings'), side: 'white' },
  { name: RepertoireName.parse('Black openings'), side: 'black' },
];

export interface RepertoireManager {
  create(name: RepertoireName, side: Side): Promise<Repertoire>;
  update(id: RepertoireId, patch: RepertoirePatch): Promise<Result<Repertoire, RepertoireNotFound>>;
  delete(id: RepertoireId): Promise<Result<void, RepertoireNotFound>>;
  /** Creates "White openings" and "Black openings" when there is no repertoire at all. */
  ensureDefaults(): Promise<void>;
}

export function createRepertoireManager(deps: {
  readonly repertoires: RepertoireRepository;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}): RepertoireManager {
  const create: RepertoireManager['create'] = async (name, side) => {
    const repertoire: Repertoire = {
      id: RepertoireId.parse(deps.ids.next()),
      name,
      side,
      createdAt: deps.clock.now().toISOString(),
    };
    await deps.repertoires.insert(repertoire);
    return repertoire;
  };

  return {
    create,
    update: (id, patch) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const updated = applyPatch(repertoire, patch);
        await deps.repertoires.save(updated);
        return Result.ok(updated);
      }),
    delete: (id) =>
      Result.gen(async function* () {
        yield* await findRepertoire(deps.repertoires, id);
        await deps.repertoires.delete(id);
        return Result.ok(undefined);
      }),
    ensureDefaults: async () => {
      if ((await deps.repertoires.list()).length > 0) return;
      for (const { name, side } of DEFAULT_REPERTOIRES) await create(name, side);
    },
  };
}

function applyPatch(repertoire: Repertoire, patch: RepertoirePatch): Repertoire {
  const named = patch.name === undefined ? repertoire : withName(repertoire, patch.name);
  if (patch.coverageThreshold === undefined) return named;
  return withCoverageThreshold(named, applyFieldUpdate(named.coverageThreshold, patch.coverageThreshold));
}
