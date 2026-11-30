import type { Epd } from '@chessbook/domain/chess/epd';
import { playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { CandidateMove } from '@chessbook/domain/explorer/candidate-move';
import { EMPTY_RESULTS, totalGames } from '@chessbook/domain/explorer/results';
import type { ExplorerMove, ExplorerPosition } from './explorer-position';
import { peerScore } from './peer-score';

export interface CandidateSources {
  readonly epd: Epd;
  readonly mover: Side;
  /** band explorer answer, undefined when unavailable */
  readonly lichess?: ExplorerPosition | undefined;
  readonly masters?: ExplorerPosition | undefined;
  /** moves saved in the repertoire at this position */
  readonly savedUcis: readonly Uci[];
}

/**
 * Union of band moves, masters moves and saved moves (in that order of first appearance), with their statistics.
 * Evaluation and badges are left empty; saved moves missing from the explorer get zero stats.
 */
export function mergeCandidates(sources: CandidateSources): CandidateMove[] {
  const bandTotal = totalGames(sources.lichess?.results ?? EMPTY_RESULTS);
  const masterTotal = totalGames(sources.masters?.results ?? EMPTY_RESULTS);
  const ucis = unique([
    ...(sources.lichess?.moves ?? []).map((move) => move.uci),
    ...(sources.masters?.moves ?? []).map((move) => move.uci),
    ...sources.savedUcis,
  ]);
  return ucis.flatMap((uci) => {
    const played = playUci(sources.epd, uci);
    if (!played) return [];
    const band = findMove(sources.lichess, uci);
    const master = findMove(sources.masters, uci);
    const peer = band?.results ?? EMPTY_RESULTS;
    const games = totalGames(peer);
    const masterGames = totalGames(master?.results ?? EMPTY_RESULTS);
    return [
      {
        uci: played.uci,
        san: played.san,
        epdAfter: played.epdAfter,
        openingName: band?.openingName ?? master?.openingName,
        eco: band?.eco ?? master?.eco,
        games,
        moveProbability: share(games, bandTotal),
        masterGames,
        masterShare: share(masterGames, masterTotal),
        peer,
        peerScore: peerScore(peer, sources.mover),
        evaluation: undefined,
        evaluationPending: false,
        badges: [],
        inRepertoire: sources.savedUcis.includes(played.uci),
      },
    ];
  });
}

function findMove(position: ExplorerPosition | undefined, uci: Uci): ExplorerMove | undefined {
  return position?.moves.find((move) => move.uci === uci);
}

function share(games: number, total: number): number {
  return total === 0 ? 0 : games / total;
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}
