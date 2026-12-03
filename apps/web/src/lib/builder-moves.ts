/** The fields of a saved move the builder sorts by. */
export interface SavedChoice {
  readonly uci: string;
  readonly mine: boolean;
  readonly disabled: boolean;
}

/** The moves the builder offers at a position. */
export interface BuilderMoves<S extends SavedChoice, C extends { readonly uci: string }> {
  /** my saved moves here (only on my turn) */
  readonly savedMine: readonly S[];
  /** my saved moves that are not disabled: they are trained and shown as arrows */
  readonly enabledSaved: readonly S[];
  readonly savedUcis: ReadonlySet<string>;
  /** the candidates not saved yet */
  readonly candidates: readonly C[];
}

/**
 * Splits a position report into my saved moves and the candidates left to choose from. Saved moves count only on my
 * turn; without a report there is nothing to offer.
 */
export function builderMoves<S extends SavedChoice, C extends { readonly uci: string }>(
  report: { readonly savedMoves: readonly S[]; readonly candidates: readonly C[] } | undefined,
  myTurn: boolean,
): BuilderMoves<S, C> {
  const savedMine = myTurn && report ? report.savedMoves.filter((move) => move.mine) : [];
  const savedUcis = new Set(savedMine.map((move) => move.uci));
  return {
    savedMine,
    enabledSaved: savedMine.filter((move) => !move.disabled),
    savedUcis,
    candidates: report?.candidates.filter((candidate) => !savedUcis.has(candidate.uci)) ?? [],
  };
}
