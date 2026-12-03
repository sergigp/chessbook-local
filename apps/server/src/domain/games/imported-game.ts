import { z } from 'zod';
import { GameSourceName } from '@chessbook/domain/games/game-source';
import { GameId } from './game-id';
import { GameResult } from './game-result';

/** A game as a game source gives it, before it is known to be mine. `*` = unfinished. */
export const ImportedGame = z.object({
  id: GameId,
  source: GameSourceName,
  url: z.string(),
  playedAt: z.iso.datetime(),
  white: z.string(),
  black: z.string(),
  whiteRating: z.number().int().optional(),
  blackRating: z.number().int().optional(),
  result: z.union([GameResult, z.literal('*')]),
  timeClass: z.string(),
  pgn: z.string(),
});
export type ImportedGame = z.infer<typeof ImportedGame>;
