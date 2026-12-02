import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { Settings } from '@chessbook/domain/settings/settings';
import type { ImportedGame } from '../../infrastructure/client/game-source';

export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export type GameOutcome = 'win' | 'loss' | 'draw';

/** mistake = I deviated; gap = opponent reached a needed position without own move; none = simply left the book. */
export type DeviationKind = 'mistake' | 'gap' | 'none';

/** Where a game left the repertoire that matched it best. */
export interface GameReview {
  readonly repertoireId: RepertoireId;
  readonly kind: DeviationKind;
  /** index of the deviating ply; undefined when the game never left the repertoire */
  readonly ply?: number | undefined;
  readonly expectedUci?: Uci | undefined;
}

/** One of my online games, stored with its review. */
export interface Game {
  /** `<source>:<native id>` */
  readonly id: string;
  readonly source: GameSourceName;
  readonly url: string;
  readonly playedAt: string;
  readonly mySide: Side;
  readonly white: string;
  readonly black: string;
  readonly whiteRating?: number | undefined;
  readonly blackRating?: number | undefined;
  readonly result: GameResult;
  readonly timeClass: string;
  readonly pgn: string;
  readonly review?: GameReview | undefined;
}

/** Undefined when the game is unfinished or `username` did not play it. */
export function createGame(imported: ImportedGame, username: string): Game | undefined {
  const mySide = mySideIn(imported, username);
  if (!mySide || imported.result === '*') return undefined;
  return {
    id: imported.id,
    source: imported.source,
    url: imported.url,
    playedAt: imported.playedAt,
    mySide,
    white: imported.white,
    black: imported.black,
    whiteRating: imported.whiteRating,
    blackRating: imported.blackRating,
    result: imported.result,
    timeClass: imported.timeClass,
    pgn: imported.pgn,
  };
}

export function withReview(game: Game, review: GameReview | undefined): Game {
  return { ...game, review };
}

export function sameReview(a: GameReview | undefined, b: GameReview | undefined): boolean {
  return (
    a?.repertoireId === b?.repertoireId && a?.kind === b?.kind && a?.ply === b?.ply && a?.expectedUci === b?.expectedUci
  );
}

export function mySideIn(game: { readonly white: string; readonly black: string }, username: string): Side | undefined {
  const me = username.toLowerCase();
  if (game.white.toLowerCase() === me) return 'white';
  if (game.black.toLowerCase() === me) return 'black';
  return undefined;
}

export function myOutcome(game: Game): GameOutcome {
  if (game.result === '1/2-1/2') return 'draw';
  const whiteWon = game.result === '1-0';
  return whiteWon === (game.mySide === 'white') ? 'win' : 'loss';
}

export function opponentOf(game: Game): { readonly name: string; readonly rating?: number | undefined } {
  return game.mySide === 'white'
    ? { name: game.black, rating: game.blackRating }
    : { name: game.white, rating: game.whiteRating };
}

/** Whether the configured username of the game's source played it (on the side stored as mine). */
export function isMyGame(game: Game, settings: Settings): boolean {
  const username = usernameFor(settings, game.source);
  return username !== undefined && mySideIn(game, username) === game.mySide;
}

/** Configured username of a source. */
export function usernameFor(settings: Settings, source: GameSourceName): string | undefined {
  return source === 'lichess' ? settings.lichessUsername : settings.chesscomUsername;
}
