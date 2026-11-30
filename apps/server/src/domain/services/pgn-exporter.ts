import { Result } from 'better-result';
import { RepertoireNotFound } from '@chessbook/domain/repertoire/errors';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { repertoirePgn } from '../pgn/repertoire-pgn';
import type { NoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';

export interface RepertoirePgnView {
  readonly name: string;
  readonly pgn: string;
}

export interface PgnExporterDeps {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  readonly notes: NoteRepository;
}

export interface PgnExporter {
  /** The repertoire's enabled moves as one PGN game (see `repertoirePgn`). */
  exportPgn(repertoireId: RepertoireId): Promise<Result<RepertoirePgnView, RepertoireNotFound>>;
}

export function createPgnExporter(deps: PgnExporterDeps): PgnExporter {
  return {
    exportPgn: async (repertoireId) => {
      const repertoire = await deps.repertoires.findById(repertoireId);
      if (!repertoire) {
        return Result.err(
          new RepertoireNotFound({ id: repertoireId, message: `Repertoire ${repertoireId} not found` }),
        );
      }
      const moves = await deps.moves.listByRepertoire(repertoireId);
      const notes = await deps.notes.listByRepertoire(repertoireId);
      return Result.ok({ name: repertoire.name, pgn: repertoirePgn({ name: repertoire.name, moves, notes }) });
    },
  };
}
