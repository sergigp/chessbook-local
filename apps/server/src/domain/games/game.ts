import { z } from 'zod';
import { Side } from '@chessbook/domain/chess/side';
import { GameSourceName } from '@chessbook/domain/games/game-source';
import type { Settings } from '@chessbook/domain/settings/settings';
import { GameId } from './game-id';
import type { GameOutcome } from './game-outcome';
import { GameResult } from './game-result';
import { GameReview } from './game-review';
import type { ImportedGame } from './imported-game';

/** One of my online games, stored with its review. */
export const Game = z.object({
  id: GameId,
  source: GameSourceName,
  url: z.string(),
  playedAt: z.iso.datetime(),
  mySide: Side,
  white: z.string(),
  black: z.string(),
  whiteRating: z.number().int().optional(),
  blackRating: z.number().int().optional(),
  result: GameResult,
  timeClass: z.string(),
  pgn: z.string(),
  review: GameReview.optional(),
});
export type Game = z.infer<typeof Game>;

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
