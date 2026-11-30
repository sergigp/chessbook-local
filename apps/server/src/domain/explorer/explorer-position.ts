import type { Results } from '@chessbook/domain/explorer/results';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';

export interface ExplorerMove {
  /** standard UCI (castling e1g1) */
  readonly uci: Uci;
  readonly san: San;
  readonly results: Results;
  readonly openingName?: string | undefined;
  readonly eco?: string | undefined;
}

export interface ExplorerTopGame {
  readonly id: string;
  readonly uci: Uci;
  readonly white: string;
  readonly black: string;
  readonly whiteRating?: number | undefined;
  readonly blackRating?: number | undefined;
  readonly year?: number | undefined;
  readonly winner?: 'white' | 'black' | undefined;
}

/** One explorer answer for a position. */
export interface ExplorerPosition {
  readonly results: Results;
  readonly moves: readonly ExplorerMove[];
  readonly openingName?: string | undefined;
  readonly eco?: string | undefined;
  readonly topGames: readonly ExplorerTopGame[];
}
