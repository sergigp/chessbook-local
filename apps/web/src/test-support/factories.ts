import type { Epd } from '@chessbook/domain/chess/epd';
import { playLine } from '@chessbook/domain/chess/position';
import { San } from '@chessbook/domain/chess/san';
import { Uci } from '@chessbook/domain/chess/uci';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import { GameReviewItem } from '@chessbook/domain/games/game-review-item';
import { PracticeStep } from '@chessbook/domain/practice/practice-step';
import { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';
import type { z } from 'zod';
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
  overrides: Partial<Pick<PlayedGame, 'black' | 'blackRating' | 'playedAt' | 'result'>> = {},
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
    uci: Uci.parse(uci),
    // the fakes key on the UCI; the SAN is only shown
    san: San.parse(uci),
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

/**
 * A mistake in a synced game (default: 3.Bc4 instead of 3.Nf3 in a White loss on Lichess), parsed like an API answer.
 *
 * @example reviewItem({ kind: 'gap', expectedUci: undefined, expectedSan: undefined })
 */
export function reviewItem(overrides: Partial<z.input<typeof GameReviewItem>> = {}): GameReviewItem {
  return GameReviewItem.parse({
    gameId: 'g1',
    source: 'lichess',
    url: 'https://lichess.org/g1',
    playedAt: '2026-11-28T18:00:00.000Z',
    mySide: 'white',
    opponent: 'magnus',
    opponentRating: 1620,
    result: 'loss',
    repertoireId: 'rep-white',
    kind: 'mistake',
    line: ['e2e4', 'e7e5'],
    sanLine: ['e4', 'e5'],
    playedUci: 'f1c4',
    playedSan: 'Bc4',
    expectedUci: 'g1f3',
    expectedSan: 'Nf3',
    ...overrides,
  });
}

/** An empty White repertoire as the list endpoint answers it. */
export function repertoireSummary(overrides: Partial<z.input<typeof RepertoireSummary>> = {}): RepertoireSummary {
  return RepertoireSummary.parse({
    id: 'white-1',
    name: 'White openings',
    side: 'white',
    mastery: 0,
    savedCount: 0,
    dueCount: 0,
    ...overrides,
  });
}

/** A practice session asking White's move after 1.e4 e5, as the practice endpoints answer it. */
export function practiceStep(overrides: Partial<z.input<typeof PracticeStep>> = {}): PracticeStep {
  return PracticeStep.parse({
    sessionId: 's1',
    status: 'prompt',
    mode: 'individual',
    side: 'white',
    line: ['e2e4', 'e7e5'],
    openingName: "King's Pawn Game",
    dueRemaining: 3,
    correct: 0,
    wrong: 0,
    hintLevel: 0,
    ...overrides,
  });
}
