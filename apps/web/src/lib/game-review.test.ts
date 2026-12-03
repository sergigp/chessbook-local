import { describe, expect, it } from 'vitest';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { GameReviewItem } from '@chessbook/domain/games/game-review-item';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import {
  accountsSubtitle,
  boardViewOf,
  connectedAccounts,
  formatScore,
  gameSiteName,
  gapDescription,
  resultBadgeLook,
  resultsLabel,
  sansOf,
  scoreTone,
  selectedRow,
  sideSwatchLabel,
  syncButtonLabel,
  type GamesTabRows,
} from './game-review';
import type { GapRow, MistakeRow, PerformanceRow } from './game-review-rows';

describe('selectedRow', () => {
  it('should pick the row with the selected id in the tab', () => {
    expect([
      selectedRow('mistakes', 'm2', rows),
      selectedRow('gaps', 'g2', rows),
      selectedRow('performance', 'p2', rows),
    ]).toEqual([
      { kind: 'mistake', row: rows.mistakes[1] },
      { kind: 'gap', row: rows.gaps[1] },
      { kind: 'performance', row: rows.performance[1] },
    ]);
  });

  it('should fall back to the first row if the id is unknown or unset', () => {
    expect([
      selectedRow('mistakes', 'g2', rows),
      selectedRow('gaps', undefined, rows),
      selectedRow('performance', 'nope', rows),
    ]).toEqual([
      { kind: 'mistake', row: rows.mistakes[0] },
      { kind: 'gap', row: rows.gaps[0] },
      { kind: 'performance', row: rows.performance[0] },
    ]);
  });

  it('should select nothing if the tab is empty', () => {
    const empty: GamesTabRows = { mistakes: [], gaps: [], performance: [] };
    expect([
      selectedRow('mistakes', 'm1', empty),
      selectedRow('gaps', undefined, empty),
      selectedRow('performance', undefined, empty),
    ]).toEqual([undefined, undefined, undefined]);
  });
});

describe('boardViewOf', () => {
  it('should show the start position as White if nothing is selected', () => {
    expect(boardViewOf(undefined)).toEqual({ line: [], orientation: 'white', arrows: [] });
  });

  it('should show a mistake with the played move in red and the expected one in green', () => {
    expect(boardViewOf({ kind: 'mistake', row: mistakeRow() })).toEqual({
      line: ['e2e4', 'e7e5'],
      orientation: 'white',
      openingName: 'Open Game',
      arrows: [
        { from: 'f1', to: 'c4', brush: 'red' },
        { from: 'g1', to: 'f3', brush: 'green' },
      ],
    });
  });

  it('should show only the played move if the repertoire has no move', () => {
    const item = reviewItem({ expectedUci: undefined, expectedSan: undefined, mySide: 'black' });
    expect(boardViewOf({ kind: 'mistake', row: mistakeRow({ item }) })).toEqual({
      line: ['e2e4', 'e7e5'],
      orientation: 'black',
      openingName: 'Open Game',
      arrows: [{ from: 'f1', to: 'c4', brush: 'red' }],
    });
  });

  it('should show a gap and a performance line without arrows', () => {
    expect([
      boardViewOf({ kind: 'gap', row: gapRow() }),
      boardViewOf({ kind: 'performance', row: performanceRow() }),
    ]).toEqual([
      { line: ['e2e4', 'c7c5'], orientation: 'white', openingName: 'Sicilian Defence', arrows: [] },
      { line: ['d2d4'], orientation: 'black', openingName: 'Queen’s Pawn', arrows: [] },
    ]);
  });
});

describe('sansOf', () => {
  it('should play the line from the start position', () => {
    expect([sansOf(['e2e4', 'e7e5', 'g1f3'] as Uci[]), sansOf([])]).toEqual([['e4', 'e5', 'Nf3'], []]);
  });

  it('should give nothing if a move is illegal', () => {
    expect(sansOf(['e2e5'] as Uci[])).toEqual([]);
  });
});

describe('scoreTone', () => {
  it('should be good from 55%, bad up to 45% and even between', () => {
    expect([0.8, 0.55, 0.54, 0.5, 0.46, 0.45, 0.1].map(scoreTone)).toEqual([
      'good',
      'good',
      'even',
      'even',
      'even',
      'bad',
      'bad',
    ]);
  });
});

describe('formatScore', () => {
  it('should round to a whole percentage', () => {
    expect([0, 0.534, 0.5, 1].map(formatScore)).toEqual(['0%', '53%', '50%', '100%']);
  });
});

describe('gapDescription', () => {
  it('should list the opening, the games and the incidence', () => {
    expect(gapDescription({ openingName: 'Sicilian Defence', games: 3, incidence: 0.042 })).toEqual(
      'Sicilian Defence, 3 games, 4.2% of games',
    );
  });

  it('should leave out what the gap lacks', () => {
    expect([
      gapDescription({ openingName: undefined, games: 1, incidence: undefined }),
      gapDescription({ openingName: 'Sicilian Defence', games: 2, incidence: undefined }),
      gapDescription({ openingName: undefined, games: 1, incidence: 0.0004 }),
    ]).toEqual(['1 game', 'Sicilian Defence, 2 games', '1 game, <0.1% of games']);
  });
});

describe('connectedAccounts', () => {
  it('should list each account with its site', () => {
    expect([
      connectedAccounts({ lichessUsername: 'magnus', chesscomUsername: 'hikaru' }),
      connectedAccounts({ lichessUsername: 'magnus' }),
      connectedAccounts({ chesscomUsername: 'hikaru' }),
      connectedAccounts({}),
    ]).toEqual([['magnus on Lichess', 'hikaru on Chess.com'], ['magnus on Lichess'], ['hikaru on Chess.com'], []]);
  });
});

describe('accountsSubtitle', () => {
  it('should say nothing until the settings load', () => {
    expect(accountsSubtitle(['magnus on Lichess'], false)).toEqual(undefined);
  });

  it('should list the accounts or say there are none', () => {
    expect([accountsSubtitle(['magnus on Lichess', 'hikaru on Chess.com'], true), accountsSubtitle([], true)]).toEqual([
      'magnus on Lichess, hikaru on Chess.com',
      'No accounts connected',
    ]);
  });
});

describe('sideSwatchLabel', () => {
  it('should name the side I played', () => {
    expect([sideSwatchLabel('white'), sideSwatchLabel('black')]).toEqual(['Playing White', 'Playing Black']);
  });
});

describe('gameSiteName', () => {
  it('should name the site a game was played on', () => {
    expect([gameSiteName('lichess'), gameSiteName('chesscom')]).toEqual(['Lichess', 'Chess.com']);
  });
});

describe('resultBadgeLook', () => {
  it('should colour wins, losses and draws', () => {
    expect([resultBadgeLook('win'), resultBadgeLook('loss'), resultBadgeLook('draw')]).toEqual([
      { label: 'Won', tone: 'success' },
      { label: 'Lost', tone: 'danger' },
      { label: 'Draw', tone: 'neutral' },
    ]);
  });
});

describe('resultsLabel', () => {
  it('should count wins, draws and losses', () => {
    expect(resultsLabel({ wins: 3, draws: 1, losses: 2 })).toEqual('3 won, 1 drawn, 2 lost');
  });
});

describe('syncButtonLabel', () => {
  it('should say whether a sync runs', () => {
    expect([syncButtonLabel(false), syncButtonLabel(true)]).toEqual(['Sync games', 'Syncing…']);
  });
});

function reviewItem(overrides: Partial<GameReviewItem> = {}): GameReviewItem {
  return {
    gameId: 'g1',
    source: 'lichess',
    url: 'https://lichess.org/g1',
    playedAt: '2026-11-28T18:00:00.000Z',
    mySide: 'white',
    opponent: 'magnus',
    opponentRating: 1620,
    result: 'loss',
    repertoireId: 'rep-white' as RepertoireId,
    kind: 'mistake',
    line: ['e2e4', 'e7e5'] as Uci[],
    sanLine: ['e4', 'e5'] as San[],
    playedUci: 'f1c4' as Uci,
    playedSan: 'Bc4' as San,
    expectedUci: 'g1f3' as Uci,
    expectedSan: 'Nf3' as San,
    openingName: 'Open Game',
    ...overrides,
  };
}

function mistakeRow(overrides: Partial<MistakeRow> = {}): MistakeRow {
  return {
    id: 'm1',
    item: reviewItem(),
    title: 'vs magnus (1620)',
    description: 'You played Bc4, your repertoire says Nf3',
    result: 'loss',
    date: 'Nov 28',
    ...overrides,
  };
}

function gapRow(overrides: Partial<GapRow> = {}): GapRow {
  return {
    id: 'g1',
    repertoireId: 'rep-white',
    mySide: 'white',
    line: ['e2e4', 'c7c5'] as Uci[],
    lineSan: '1. e4 c5',
    openingName: 'Sicilian Defence',
    games: 2,
    incidence: 0.3,
    item: reviewItem({ kind: 'gap' }),
    ...overrides,
  };
}

function performanceRow(overrides: Partial<PerformanceRow> = {}): PerformanceRow {
  return {
    id: 'p1',
    side: 'black',
    line: ['d2d4'] as Uci[],
    lineSan: '1. d4',
    name: 'Queen’s Pawn',
    games: 4,
    wins: 2,
    draws: 1,
    losses: 1,
    score: 0.625,
    ...overrides,
  };
}

const rows: GamesTabRows = {
  mistakes: [mistakeRow(), mistakeRow({ id: 'm2', result: 'win' })],
  gaps: [gapRow(), gapRow({ id: 'g2', games: 1 })],
  performance: [performanceRow(), performanceRow({ id: 'p2', name: 'London System' })],
};
