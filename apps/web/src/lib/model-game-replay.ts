import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { ModelGameMoves } from './model-game-moves';

export interface ReplayPosition {
  /** the ply shown, within the game */
  readonly ply: number;
  /** the game's last ply (0 while it is not loaded) */
  readonly total: number;
  readonly epd: Epd;
  /** the move that led to the position, none at the start */
  readonly lastMove?: Uci;
}

/**
 * Where the viewer stands in a model game: the chosen ply, or the user's position until one is chosen, kept within
 * the game.
 */
export function replayPosition(game: ModelGameMoves | undefined, chosenPly: number | undefined): ReplayPosition {
  const total = game?.moves.length ?? 0;
  const ply = Math.min(chosenPly ?? game?.startPly ?? 0, total);
  const move = ply === 0 ? undefined : game?.moves[ply - 1];
  return { ply, total, epd: move?.epdAfter ?? START_EPD, lastMove: move?.uci };
}

/** A ply to go to, kept between the start and the end of the game. */
export function clampPly(ply: number, total: number): number {
  return Math.max(0, Math.min(total, ply));
}

/** "Back to your position" is offered when the game was opened past the start and the viewer has moved away. */
export function showsBackToPosition(game: ModelGameMoves, ply: number): boolean {
  return game.startPly > 0 && ply !== game.startPly;
}
