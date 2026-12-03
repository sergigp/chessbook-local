import { Result } from 'better-result';
import type { PlayedMove } from '@chessbook/domain/chess/position';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import { RepertoireNotFound } from '../repertoire/errors';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { isMyGame } from '../games/game';
import { pliesOf } from '../games/game-plies';
import { repertoireFromTally, tallyMoves, type ImportedMove } from '../games/repertoire-from-games';
import type { GameRepository } from '../../infrastructure/repositories/sqlite-game-repository';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { IdGenerator } from '../../infrastructure/shared/id-generator';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';

export interface ImportFromGamesRequest {
  readonly repertoireId: RepertoireId;
  readonly source: GameSourceName | 'all';
  readonly minGames: number;
}

export interface GameRepertoireImporterDeps {
  readonly games: GameRepository;
  readonly repertoires: RepertoireRepository;
  readonly repertoireMoves: RepertoireMoveRepository;
  readonly settings: SettingsRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface GameRepertoireImporter {
  /**
   * Builds the repertoire from my stored games with its side: my most played move (≥ minGames) at my turn, every
   * opponent reply seen ≥ minGames, up to 20 plies. Already stored moves are skipped, and no own move is added
   * where one is already stored.
   */
  import(request: ImportFromGamesRequest): Promise<Result<RepertoireDelta, RepertoireNotFound>>;
}

export function createGameRepertoireImporter(deps: GameRepertoireImporterDeps): GameRepertoireImporter {
  return {
    import: (request) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, request.repertoireId);
        const tally = tallyMoves(await myGamesPlies(deps, repertoire, request.source));
        const storedMoves = await deps.repertoireMoves.listByRepertoire(repertoire.id);
        const stored = storedKeys(storedMoves);
        const withOwnMove = new Set(storedMoves.filter((move) => move.mine).map((move) => move.epd));
        const imported = repertoireFromTally(
          tally,
          repertoire.side,
          request.minGames,
          (move) => stored.has(`${move.epdBefore}|${move.uci}`),
          (epd) => withOwnMove.has(epd),
        );
        await deps.repertoireMoves.insert(imported.map((move) => toRepertoireMove(deps, repertoire, move)));
        return Result.ok({ added: imported.length, removed: 0 });
      }),
  };
}

async function findRepertoire(
  repertoires: RepertoireRepository,
  id: RepertoireId,
): Promise<Result<Repertoire, RepertoireNotFound>> {
  const repertoire = await repertoires.findById(id);
  return repertoire
    ? Result.ok(repertoire)
    : Result.err(new RepertoireNotFound({ id, message: `Repertoire ${id} not found` }));
}

async function myGamesPlies(
  deps: GameRepertoireImporterDeps,
  repertoire: Repertoire,
  source: GameSourceName | 'all',
): Promise<PlayedMove[][]> {
  const settings = settingsOrDefaults(await deps.settings.get());
  return (await deps.games.list())
    .filter(
      (game) =>
        isMyGame(game, settings) && game.mySide === repertoire.side && (source === 'all' || game.source === source),
    )
    .map((game) => pliesOf(game.pgn));
}

function storedKeys(moves: readonly RepertoireMove[]): Set<string> {
  return new Set(moves.map((move) => `${move.epd}|${move.uci}`));
}

function toRepertoireMove(
  deps: GameRepertoireImporterDeps,
  repertoire: Repertoire,
  { move, mine }: ImportedMove,
): RepertoireMove {
  return {
    id: RepertoireMoveId.parse(deps.ids.next()),
    repertoireId: repertoire.id,
    epd: move.epdBefore,
    uci: move.uci,
    san: move.san,
    epdAfter: move.epdAfter,
    mine,
    source: 'import',
    disabled: false,
    createdAt: deps.clock.now().toISOString(),
  };
}
