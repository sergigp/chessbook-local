import { playLine } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { GameReviewItem } from '@chessbook/domain/games/game-review-item';
import type { Settings } from '@chessbook/domain/settings/settings';
import { formatIncidence, type GapRow, type MistakeRow, type PerformanceRow } from './game-review-rows';
import { plural } from './plural';

export type GamesTab = 'mistakes' | 'gaps' | 'performance';

/** The rows of every tab of the game review. */
export interface GamesTabRows {
  readonly mistakes: readonly MistakeRow[];
  readonly gaps: readonly GapRow[];
  readonly performance: readonly PerformanceRow[];
}

/** A played move (red) or the repertoire's move (green). */
export interface ReviewArrow {
  readonly from: string;
  readonly to: string;
  readonly brush: 'red' | 'green';
}

/** What the board shows for the selected row. */
export interface BoardView {
  readonly line: readonly Uci[];
  readonly orientation: Side;
  readonly arrows: readonly ReviewArrow[];
  readonly openingName?: string;
}

export type ScoreTone = 'good' | 'even' | 'bad';

/** How a game result reads on its badge. */
export interface ResultBadgeLook {
  readonly label: string;
  readonly tone: 'success' | 'danger' | 'neutral';
}

/** The row shown on the board and under it, tagged by the tab it comes from. */
export type SelectedRow =
  | { readonly kind: 'mistake'; readonly row: MistakeRow }
  | { readonly kind: 'gap'; readonly row: GapRow }
  | { readonly kind: 'performance'; readonly row: PerformanceRow };

/** The row of `tab` with id `selectedId`, else that tab's first row; undefined when the tab is empty. */
export function selectedRow(
  tab: GamesTab,
  selectedId: string | undefined,
  rows: GamesTabRows,
): SelectedRow | undefined {
  const pick = <T extends { readonly id: string }>(candidates: readonly T[]) =>
    candidates.find((row) => row.id === selectedId) ?? candidates[0];
  switch (tab) {
    case 'mistakes': {
      const row = pick(rows.mistakes);
      return row && { kind: 'mistake', row };
    }
    case 'gaps': {
      const row = pick(rows.gaps);
      return row && { kind: 'gap', row };
    }
    case 'performance': {
      const row = pick(rows.performance);
      return row && { kind: 'performance', row };
    }
    default: {
      const exhaustive: never = tab;
      return exhaustive;
    }
  }
}

/** The line, orientation and arrows to show for `selected`: the start position as White when nothing is selected. */
export function boardViewOf(selected: SelectedRow | undefined): BoardView {
  if (!selected) return { line: [], orientation: 'white', arrows: [] };
  switch (selected.kind) {
    case 'mistake': {
      const { item } = selected.row;
      return {
        line: item.line,
        orientation: item.mySide,
        openingName: item.openingName,
        arrows: [arrowOf(item.playedUci, 'red'), ...(item.expectedUci ? [arrowOf(item.expectedUci, 'green')] : [])],
      };
    }
    case 'gap':
      return {
        line: selected.row.line,
        orientation: selected.row.mySide,
        openingName: selected.row.openingName,
        arrows: [],
      };
    case 'performance':
      return { line: selected.row.line, orientation: selected.row.side, openingName: selected.row.name, arrows: [] };
    default: {
      const exhaustive: never = selected;
      return exhaustive;
    }
  }
}

/** The SAN of each move of `line` from the start position; empty if a move is illegal. */
export function sansOf(line: readonly Uci[]): string[] {
  return (playLine([...line]) ?? []).map((move) => move.san);
}

/** 55% or more is good, 45% or less is bad. */
export function scoreTone(score: number): ScoreTone {
  if (score >= 0.55) return 'good';
  if (score <= 0.45) return 'bad';
  return 'even';
}

/** `0.534` → `53%`. */
export function formatScore(score: number): string {
  return `${Math.round(score * 100)}%`;
}

/** `Italian Game, 3 games, 4.2% of games`: the parts a gap has. */
export function gapDescription(row: Pick<GapRow, 'openingName' | 'games' | 'incidence'>): string {
  const incidence = formatIncidence(row.incidence);
  return [row.openingName, plural(row.games, 'game'), incidence && `${incidence} of games`].filter(Boolean).join(', ');
}

/** `['magnus on Lichess', 'hikaru on Chess.com']`: the accounts my games are synced from. */
export function connectedAccounts(settings: Pick<Settings, 'lichessUsername' | 'chesscomUsername'>): string[] {
  return [
    ...(settings.lichessUsername ? [`${settings.lichessUsername} on Lichess`] : []),
    ...(settings.chesscomUsername ? [`${settings.chesscomUsername} on Chess.com`] : []),
  ];
}

/** The games panel's subtitle: nothing until the settings load, then the accounts or that there are none. */
export function accountsSubtitle(accounts: readonly string[], loaded: boolean): string | undefined {
  if (!loaded) return undefined;
  return accounts.length > 0 ? accounts.join(', ') : 'No accounts connected';
}

export function sideSwatchLabel(side: Side): string {
  return side === 'white' ? 'Playing White' : 'Playing Black';
}

export function gameSiteName(source: GameReviewItem['source']): string {
  return source === 'lichess' ? 'Lichess' : 'Chess.com';
}

export function resultBadgeLook(result: GameReviewItem['result']): ResultBadgeLook {
  switch (result) {
    case 'win':
      return { label: 'Won', tone: 'success' };
    case 'loss':
      return { label: 'Lost', tone: 'danger' };
    case 'draw':
      return { label: 'Draw', tone: 'neutral' };
    default: {
      const exhaustive: never = result;
      return exhaustive;
    }
  }
}

/** `3 won, 1 drawn, 2 lost`. */
export function resultsLabel(results: Pick<PerformanceRow, 'wins' | 'draws' | 'losses'>): string {
  return `${results.wins} won, ${results.draws} drawn, ${results.losses} lost`;
}

export function syncButtonLabel(pending: boolean): string {
  return pending ? 'Syncing…' : 'Sync games';
}

function arrowOf(uci: string, brush: ReviewArrow['brush']): ReviewArrow {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), brush };
}
