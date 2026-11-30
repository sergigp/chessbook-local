import type { Epd } from '@chessbook/domain/chess/epd';
import { playUci, sideToMove } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import { evaluationCp, type Evaluation } from '@chessbook/domain/explorer/evaluation';
import { scoreFor, totalGames } from '@chessbook/domain/explorer/results';
import type { ExplorerPosition } from '../explorer/explorer-position';

/** What is known about one candidate move at a position (band explorer, masters, engine). */
export interface MoveCharacteristics {
  readonly uci: Uci;
  readonly san: San;
  readonly epdAfter: Epd;
  /** band games */
  readonly games: number;
  /** band popularity, 0..1 */
  readonly moveProbability: number;
  /** mover's peer score in the band (win 1, draw ½), undefined without games */
  readonly peerScore?: number | undefined;
  /** share of masters games, 0 when unknown */
  readonly masterShare: number;
  /** centipawns lost versus the best move (mover's view, ≥ 0), undefined when unknown */
  readonly evalLoss?: number | undefined;
}

/** Evaluations known for the position and the positions after each candidate. */
export interface KnownEvaluations {
  readonly before?: Evaluation | undefined;
  readonly after: ReadonlyMap<Epd, Evaluation | undefined>;
}

/** Characteristics of every band explorer move at `epd`. */
export function moveCharacteristics(
  epd: Epd,
  band: ExplorerPosition,
  masters: ExplorerPosition | undefined,
  evaluations: KnownEvaluations,
): MoveCharacteristics[] {
  const mover = sideToMove(epd);
  const total = totalGames(band.results);
  const mastersTotal = masters ? totalGames(masters.results) : 0;
  return band.moves.flatMap((move) => {
    const played = playUci(epd, move.uci);
    if (!played || total === 0) return [];
    const masterMove = masters?.moves.find((candidate) => candidate.uci === played.uci);
    const games = totalGames(move.results);
    return [
      {
        uci: played.uci,
        san: played.san,
        epdAfter: played.epdAfter,
        games,
        moveProbability: games / total,
        peerScore: scoreFor(move.results, mover),
        masterShare: masterMove && mastersTotal > 0 ? totalGames(masterMove.results) / mastersTotal : 0,
        evalLoss: evalLoss(mover, evaluations.before, evaluations.after.get(played.epdAfter)),
      },
    ];
  });
}

function evalLoss(mover: Side, before: Evaluation | undefined, after: Evaluation | undefined): number | undefined {
  if (!before || !after) return undefined;
  const sign = mover === 'white' ? 1 : -1;
  return Math.max(0, sign * evaluationCp(before) - sign * evaluationCp(after));
}
