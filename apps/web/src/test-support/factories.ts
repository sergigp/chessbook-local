import type { Epd } from '@chessbook/domain/chess/epd';
import { playLine } from '@chessbook/domain/chess/position';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import type { fakeExplorerClient } from '@chessbook/server/testing/fake-explorer-client';
import type { fakeGameSource } from '@chessbook/server/testing/fake-game-source';
import { parseMoves } from './in-process-api';

type PlayedGame = NonNullable<Parameters<typeof fakeGameSource>[1]>[number];
type ExplorerPosition = NonNullable<NonNullable<Parameters<typeof fakeExplorerClient>[0]>['lichess']>[string];

/** 10:00 UTC on day `date` of November 2026, as an ISO string. */
export function gameDay(date: number): string {
  return new Date(Date.UTC(2026, 10, date, 10)).toISOString();
}

/**
 * A game `me` played as White, for `fakeGameSource(source, [game])` (default: against `rival`, on `gameDay(10)`, won).
 *
 * @example playedGame('chesscom', 'g1', ['e4', 'e5', 'Bc4'], { black: 'alice', playedAt: gameDay(2), result: '0-1' })
 */
export function playedGame(
  source: GameSourceName,
  nativeId: string,
  sans: readonly string[],
  overrides: { black?: string; blackRating?: number; playedAt?: string; result?: '1-0' | '0-1' | '1/2-1/2' } = {},
): PlayedGame {
  const moves = sans.map((san, index) => (index % 2 === 0 ? `${index / 2 + 1}. ${san}` : san)).join(' ');
  const black = overrides.black ?? 'rival';
  return {
    id: `${source}:${nativeId}`,
    source,
    url: `https://example.com/${nativeId}`,
    playedAt: overrides.playedAt ?? gameDay(10),
    white: 'me',
    black,
    whiteRating: 1500,
    blackRating: overrides.blackRating,
    result: overrides.result ?? '1-0',
    timeClass: 'rapid',
    pgn: `[Event "Test"]\n[White "me"]\n[Black "${black}"]\n\n${moves} *\n`,
  };
}

/**
 * An explorer position for `fakeExplorerClient`: each move (UCI) with its game count, all won by White.
 *
 * @example fakeExplorerClient({ lichess: { [epdAfter('e4')]: explorerPosition({ e7e5: 600, c7c5: 400 }) } })
 */
export function explorerPosition(games: Record<string, number>): ExplorerPosition {
  const moves = Object.entries(games).map(([uci, count]) => ({
    uci: uci as never,
    san: uci as never,
    results: { white: count, draws: 0, black: 0 },
  }));
  const total = Object.values(games).reduce((sum, count) => sum + count, 0);
  return { results: { white: total, draws: 0, black: 0 }, moves, topGames: [] };
}

/** EPD after `moves` (as in `parseMoves`: `'1.e4 e5'`) from the start position. */
export function epdAfter(moves: string): Epd {
  const epd = playLine(parseMoves(moves))?.at(-1)?.epdAfter;
  if (!epd) throw new Error(`illegal line ${moves}`);
  return epd;
}
