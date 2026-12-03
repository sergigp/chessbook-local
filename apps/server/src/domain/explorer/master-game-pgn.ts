/** What Lichess answers for a masters game id: its PGN, or that it does not know the game. */
export type MasterGamePgn = { readonly kind: 'found'; readonly pgn: string } | { readonly kind: 'unknown' };
