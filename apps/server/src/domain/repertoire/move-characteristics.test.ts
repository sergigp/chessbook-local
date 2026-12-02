import { describe, expect, it } from 'vitest';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { Results } from '@chessbook/domain/explorer/results';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { moveCharacteristics } from './move-characteristics';

const AFTER_E4 = after(['e2e4']);
const AFTER_D4 = after(['d2d4']);

describe('moveCharacteristics', () => {
  it('should describe every legal band move with its masters share and eval loss for white', () => {
    const band = position([
      ['e2e4', { white: 30, draws: 20, black: 10 }],
      ['d2d4', { white: 10, draws: 0, black: 30 }],
      ['e2e5', { white: 5, draws: 0, black: 0 }],
    ]);
    const masters = position([
      ['d2d4', { white: 10, draws: 10, black: 5 }],
      ['c2c4', { white: 50, draws: 20, black: 5 }],
    ]);
    const evaluations = {
      before: cp(30),
      after: new Map([
        [AFTER_E4, cp(40)],
        [AFTER_D4, cp(-20)],
      ]),
    };

    expect(moveCharacteristics(START_EPD, band, masters, evaluations)).toEqual([
      {
        uci: 'e2e4',
        san: 'e4',
        epdAfter: AFTER_E4,
        games: 60,
        moveProbability: 60 / 105,
        peerScore: 40 / 60,
        masterShare: 0,
        evalLoss: 0,
      },
      {
        uci: 'd2d4',
        san: 'd4',
        epdAfter: AFTER_D4,
        games: 40,
        moveProbability: 40 / 105,
        peerScore: 10 / 40,
        masterShare: 0.25,
        evalLoss: 50,
      },
    ]);
  });

  it('should measure the eval loss from black and leave unknown values undefined', () => {
    const epd = AFTER_E4;
    const band = position([
      ['e7e5', { white: 10, draws: 0, black: 30 }],
      ['c7c5', { white: 0, draws: 0, black: 0 }],
    ]);
    const evaluations = { before: cp(20), after: new Map([[after(['e2e4', 'e7e5']), cp(60)]]) };

    expect(moveCharacteristics(epd, band, undefined, evaluations)).toEqual([
      expect.objectContaining({ uci: 'e7e5', peerScore: 0.75, masterShare: 0, evalLoss: 40 }),
      expect.objectContaining({ uci: 'c7c5', games: 0, peerScore: undefined, evalLoss: undefined }),
    ]);
  });

  it('should list nothing for a position without band games', () => {
    const band = position([['e2e4', { white: 0, draws: 0, black: 0 }]]);

    expect(moveCharacteristics(START_EPD, band, undefined, { after: new Map() })).toEqual([]);
  });
});

function position(moves: [string, Results][]): ExplorerPosition {
  const results = moves.reduce<Results>(
    (sum, [, move]) => ({
      white: sum.white + move.white,
      draws: sum.draws + move.draws,
      black: sum.black + move.black,
    }),
    { white: 0, draws: 0, black: 0 },
  );
  return {
    results,
    moves: moves.map(([uci, moveResults]) => ({ uci: uci as Uci, san: uci as San, results: moveResults })),
    topGames: [],
  };
}

function cp(value: number): Evaluation {
  return { cp: value, depth: 20, source: 'cloud' };
}

function after(line: string[]): Epd {
  return epdAfterLine(line as Uci[]) as Epd;
}
