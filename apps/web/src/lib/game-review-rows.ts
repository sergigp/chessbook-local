import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { GameReviewItem } from '@chessbook/domain/games/game-review-item';
import type { OpeningPerformance } from '@chessbook/domain/games/opening-performance';
import { toMoveRows } from './move-rows';

/** A game where I left my repertoire. */
export interface MistakeRow {
  readonly id: string;
  readonly item: GameReviewItem;
  readonly title: string;
  readonly description: string;
  readonly result: GameReviewItem['result'];
  readonly date: string;
}

/** An opponent move I have no answer for, merged across games. */
export interface GapRow {
  readonly id: string;
  readonly repertoireId: string;
  readonly mySide: Side;
  /** line up to and including the opponent's move: where the builder should open */
  readonly line: readonly Uci[];
  readonly lineSan: string;
  readonly openingName?: string;
  readonly games: number;
  readonly incidence?: number;
  /** the most recent game, to show on the board */
  readonly item: GameReviewItem;
}

export interface PerformanceRow {
  readonly id: string;
  readonly side: Side;
  readonly line: readonly Uci[];
  readonly lineSan: string;
  readonly name: string;
  readonly games: number;
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
  readonly score: number;
}

/** `['e4','e5','Nf3']` → `1. e4 e5 2. Nf3`; from an odd ply: `1… e5 2. Nf3`. */
export function formatSanLine(sans: readonly string[], startPly = 0): string {
  return toMoveRows(sans, { startPly })
    .map((row) =>
      row.white
        ? `${row.moveNumber}. ${row.white.san}${row.black ? ` ${row.black.san}` : ''}`
        : `${row.moveNumber}… ${row.black?.san ?? ''}`,
    )
    .join(' ');
}

/** `2026-11-28T…` → `Nov 28` (this year) or `Nov 28, 2025`. */
export function formatGameDate(iso: string, now: Date): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** Newest first. */
export function toMistakeRows(items: readonly GameReviewItem[], now: Date): MistakeRow[] {
  return items
    .filter((item) => item.kind === 'mistake')
    .toSorted((a, b) => b.playedAt.localeCompare(a.playedAt))
    .map((item) => ({
      id: item.gameId,
      item,
      title: `vs ${item.opponent}${item.opponentRating ? ` (${item.opponentRating})` : ''}`,
      description: item.expectedSan
        ? `You played ${item.playedSan}, your repertoire says ${item.expectedSan}`
        : `You played ${item.playedSan}`,
      result: item.result,
      date: formatGameDate(item.playedAt, now),
    }));
}

/** One row per (repertoire, position, opponent move), most frequent first, then by incidence. */
export function toGapRows(items: readonly GameReviewItem[]): GapRow[] {
  const groups = new Map<string, GameReviewItem[]>();
  items
    .filter((item) => item.kind === 'gap')
    .forEach((item) => {
      const key = `${item.repertoireId}|${[...item.line, item.playedUci].join(',')}`;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    });
  return [...groups.entries()]
    .map(([id, group]) => {
      const latest = group.reduce((newest, item) => (item.playedAt.localeCompare(newest.playedAt) > 0 ? item : newest));
      return {
        id,
        repertoireId: latest.repertoireId,
        mySide: latest.mySide,
        line: [...latest.line, latest.playedUci],
        lineSan: formatSanLine([...latest.sanLine, latest.playedSan]),
        openingName: latest.openingName,
        games: group.length,
        incidence: latest.incidence,
        item: latest,
      };
    })
    .toSorted((a, b) => b.games - a.games || (b.incidence ?? 0) - (a.incidence ?? 0));
}

export function toPerformanceRows(performance: readonly OpeningPerformance[]): PerformanceRow[] {
  return performance
    .map((entry) => ({
      id: `${entry.side}|${entry.line.join(',')}`,
      side: entry.side,
      line: entry.line,
      lineSan: entry.sanLine.length ? formatSanLine(entry.sanLine) : 'Starting position',
      name:
        entry.name ??
        (entry.sanLine.length ? 'Unnamed line' : `All games as ${entry.side === 'white' ? 'White' : 'Black'}`),
      games: entry.games,
      wins: entry.wins,
      draws: entry.draws,
      losses: entry.losses,
      score: entry.score,
    }))
    .toSorted((a, b) => b.games - a.games);
}

/** `0.034` → `3.4%`, `0.0004` → `<0.1%`. */
export function formatIncidence(incidence: number | undefined): string | undefined {
  if (incidence === undefined) return undefined;
  if (incidence < 0.001) return '<0.1%';
  return `${(incidence * 100).toFixed(incidence < 0.1 ? 1 : 0)}%`;
}
