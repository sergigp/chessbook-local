import type { z } from 'zod';
import { Game } from '../../domain/games/game';

/** A valid lichess rapid game I won with white; override any field (plain strings are parsed into their brands). */
export function aGame(overrides: Partial<z.input<typeof Game>> = {}): Game {
  return Game.parse({
    id: 'lichess:game0001',
    source: 'lichess',
    url: 'https://lichess.org/game0001',
    playedAt: '2026-11-10T10:00:00.000Z',
    mySide: 'white',
    white: 'me',
    black: 'rival',
    whiteRating: 1500,
    result: '1-0',
    timeClass: 'rapid',
    pgn: '1. e4 e5 1-0',
    ...overrides,
  });
}
