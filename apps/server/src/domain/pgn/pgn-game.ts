/** A move of a parsed PGN, as written (SAN, not yet validated), with its comments and continuations. */
export interface PgnMoveNode {
  readonly san: string;
  /** Comment texts after the move, without embedded commands such as `[%clk …]` or `[%cal …]`. */
  readonly comments: readonly string[];
  /** First child = main line, others = variations. */
  readonly children: readonly PgnMoveNode[];
}

/** One game (or study chapter) of a PGN text. */
export interface PgnGame {
  readonly headers: ReadonlyMap<string, string>;
  /** Moves from the starting position: first = main line, others = variations. */
  readonly moves: readonly PgnMoveNode[];
}
