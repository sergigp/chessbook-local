import { z } from 'zod';

/** FEN without halfmove/fullmove clocks; ep square only when an ep capture is legal. Positions are keyed by it. */
export const Epd = z
  .string()
  .regex(/^[pnbrqkPNBRQK1-8/]+ [wb] (-|[KQkq]{1,4}) (-|[a-h][36])$/, 'Invalid EPD')
  .brand('Epd');
export type Epd = z.infer<typeof Epd>;

export const START_EPD = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -' as Epd;

/** Full FEN for APIs that require clocks (explorer, cloud eval). */
export function epdToFen(epd: Epd): string {
  return `${epd} 0 1`;
}
