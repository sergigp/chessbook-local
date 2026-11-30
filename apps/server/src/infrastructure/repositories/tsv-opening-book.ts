import type { Epd } from '@chessbook/domain/chess/epd';

export interface OpeningName {
  readonly eco: string;
  readonly name: string;
}

/** Opening names from lichess-org/chess-openings, keyed by EPD. */
export interface OpeningBook {
  lookup(epd: Epd): OpeningName | undefined;
  /** Name of the deepest named position among `epds` (positions along a line, in order). */
  nameAlong(epds: readonly Epd[]): OpeningName | undefined;
}

// TODO(A2): loadTsvOpeningBook(directory) implementing OpeningBook.
