import { describe, expect, it } from 'vitest';
import { Square } from '@chessbook/domain/explorer/square';
import fc from 'fast-check';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine, playUci } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Plan } from '@chessbook/domain/explorer/plan';
import { recordedMastersPositions } from '../../infrastructure/testing/recorded-explorer';
import type { ExplorerPosition } from './explorer-position';
import { derivePlans, MAX_PLANS, mostPlayedMove, type PlanStep } from './plan-derivation';

const OPEN_SICILIAN = ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4'];
const PIANISSIMO = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6'];

describe('plan derivation', () => {
  it('should describe recaptures, development and pawn moves weighted along the main line', () => {
    const steps = [
      step(OPEN_SICILIAN, [['c5d4', 100]]),
      step(
        [...OPEN_SICILIAN, 'c5d4'],
        [
          ['f3d4', 90],
          ['d1d4', 10],
        ],
      ),
      step([...OPEN_SICILIAN, 'c5d4', 'f3d4'], [['g8f6', 100]]),
      step(
        [...OPEN_SICILIAN, 'c5d4', 'f3d4', 'g8f6'],
        [
          ['b1c3', 80],
          ['f2f3', 20],
        ],
      ),
    ];

    expect(rounded(derivePlans(steps, 'white'))).toEqual([
      plan('f3', 'd4', 'The knight on f3 generally', 'recaptures the pawn on d4', 0.9),
      plan('b1', 'c3', 'The queenside knight usually', 'develops to c3', 0.72),
      plan('f2', 'f3', 'A common pawn move is', 'f3', 0.18),
      plan('d1', 'd4', 'The queen on d1 generally', 'recaptures the pawn on d4', 0.1),
    ]);
  });

  it('should describe castling and bishop development', () => {
    const steps = [
      step(PIANISSIMO, [
        ['e1g1', 50],
        ['c2c3', 30],
        ['c1g5', 20],
      ]),
    ];

    expect(rounded(derivePlans(steps, 'white'))).toEqual([
      plan('e1', 'g1', 'White typically', 'castles kingside', 0.5),
      plan('c2', 'c3', 'A common pawn move is', 'c3', 0.3),
      plan('c1', 'g5', 'The dark-squared bishop typically', 'develops to g5', 0.2),
    ]);
  });

  it('should only describe the moves of the given side', () => {
    const steps = [
      step(PIANISSIMO, [
        ['e1g1', 50],
        ['c2c3', 50],
      ]),
      step([...PIANISSIMO, 'e1g1'], [['e8g8', 100]]),
    ];

    expect(rounded(derivePlans(steps, 'black'))).toEqual([
      plan('e8', 'g8', 'Black typically', 'castles kingside', 0.5),
    ]);
  });

  it.each<[string, string[], string, 'white' | 'black', string, string]>([
    [
      'the development of a knight of black',
      ['e2e4'],
      'g8f6',
      'black',
      'The kingside knight usually',
      'develops to f6',
    ],
    [
      'the development of the light-squared bishop',
      ['e2e4', 'e7e5'],
      'f1c4',
      'white',
      'The light-squared bishop typically',
      'develops to c4',
    ],
    [
      'queenside castling',
      ['d2d4', 'd7d5', 'b1c3', 'b8c6', 'c1f4', 'c8f5', 'd1d2', 'd8d7'],
      'e1c1',
      'white',
      'White typically',
      'castles queenside',
    ],
    ['a rook move', ['b1c3', 'b8c6', 'a1b1', 'a8b8'], 'b1a1', 'white', 'The rook on b1 often', 'moves to a1'],
    ['a king step', ['e2e4', 'e7e5'], 'e1e2', 'white', 'The king often', 'steps to e2'],
    ['a queen move', ['e2e4', 'e7e5'], 'd1h5', 'white', 'The queen often', 'goes to h5'],
    [
      'a knight move off its home square',
      ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
      'f3g5',
      'white',
      'The knight on f3 often',
      'goes to g5',
    ],
    [
      'a piece capture',
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'],
      'b5c6',
      'white',
      'The bishop on b5 often',
      'captures the knight on c6',
    ],
    ['a pawn capture', ['e2e4', 'd7d5'], 'e4d5', 'white', 'A common pawn capture is', 'exd5'],
    [
      'a pawn check without its check sign',
      ['e2e4', 'f7f6', 'd2d4', 'e8f7', 'e4e5', 'a7a6'],
      'e5e6',
      'white',
      'A common pawn move is',
      'e6',
    ],
  ])('should describe %s', (_, line, uci, side, lead, emphasis) => {
    const plans = derivePlans([step(line, [[uci, 100]])], side);

    expect(plans).toEqual([plan(uci.slice(0, 2), uci.slice(2, 4), lead, emphasis, 1)]);
  });

  it('should keep a plan expected exactly at the minimum frequency', () => {
    const plans = derivePlans(
      [
        step(
          ['e2e4', 'e7e5'],
          [
            ['g1f3', 95],
            ['f1c4', 5],
          ],
        ),
      ],
      'white',
    );

    expect(plans.map(({ to, frequency }) => ({ to, frequency }))).toEqual([
      { to: 'f3', frequency: 0.95 },
      { to: 'c4', frequency: 0.05 },
    ]);
  });

  it('should follow the first of equally played moves along the main line', () => {
    const steps = [
      step(
        ['e2e4'],
        [
          ['e7e5', 50],
          ['c7c5', 50],
        ],
      ),
      step(['e2e4', 'e7e5'], [['g1f3', 100]]),
    ];

    expect([mostPlayedMove(steps[0]?.position as ExplorerPosition), rounded(derivePlans(steps, 'white'))]).toEqual([
      'e7e5',
      [plan('g1', 'f3', 'The kingside knight usually', 'develops to f3', 0.5)],
    ]);
  });

  it('should not reach past a position without games', () => {
    const empty: PlanStep = {
      epd: epdAfterLine(['e2e4'] as Uci[]) as Epd,
      position: {
        results: { white: 0, draws: 0, black: 0 },
        moves: [{ uci: 'e7e5' as Uci, san: 'e5' as San, results: { white: 0, draws: 0, black: 0 } }],
        topGames: [],
      },
    };

    expect(derivePlans([empty, step(['e2e4', 'e7e5'], [['g1f3', 100]])], 'white')).toEqual([]);
  });

  it('should not call a capture on another square than the main line capture a recapture', () => {
    const exchange = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6'];
    const steps = [step(exchange, [['d7c6', 100]]), step([...exchange, 'd7c6'], [['f3e5', 100]])];

    expect(derivePlans(steps, 'white')).toEqual([
      plan('f3', 'e5', 'The knight on f3 often', 'captures the pawn on e5', 1),
    ]);
  });

  it('should derive plans from the recorded masters main line', () => {
    const masters = recordedMastersPositions();

    const plans = derivePlans(mainLine(masters, epdAfterLine(PIANISSIMO as Uci[]) as Epd), 'white');

    expect(plans.map((idea) => idea.text)).toEqual([
      'White typically castles kingside',
      'A common pawn move is c3',
      'The queenside knight usually develops to c3',
      'The dark-squared bishop typically develops to g5',
      'The bishop on c4 often goes to b3',
      'The queenside knight usually develops to d2',
    ]);
  });

  it('should keep at most seven plans by decreasing frequency', () => {
    const masters = recordedMastersPositions();
    const steps = mainLine(masters, START_EPD);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: steps.length }), fc.constantFrom('white', 'black'), (from, side) => {
        const plans = derivePlans(steps.slice(from), side);
        expect(plans.length).toBeLessThanOrEqual(MAX_PLANS);
        expect(plans.every((idea, index) => index === 0 || (plans[index - 1]?.frequency ?? 0) >= idea.frequency)).toBe(
          true,
        );
        expect(plans.every((idea) => idea.text.endsWith(idea.emphasis))).toBe(true);
      }),
    );
  });
});

function step(line: string[], moves: [string, number][]): PlanStep {
  const epd = epdAfterLine(line as Uci[]) as Epd;
  const total = moves.reduce((sum, [, games]) => sum + games, 0);
  return {
    epd,
    position: {
      results: { white: total, draws: 0, black: 0 },
      moves: moves.map(([uci, games]) => ({
        uci: uci as Uci,
        san: (playUci(epd, uci)?.san ?? uci) as San,
        results: { white: games, draws: 0, black: 0 },
      })),
      topGames: [],
    },
  };
}

function mainLine(masters: Record<string, ExplorerPosition>, from: Epd): PlanStep[] {
  const steps: PlanStep[] = [];
  for (let epd: Epd | undefined = from, position = masters[from]; epd && position && steps.length < 12;) {
    steps.push({ epd, position });
    const top = mostPlayedMove(position);
    epd = top && playUci(epd, top)?.epdAfter;
    position = epd && masters[epd];
  }
  return steps;
}

function plan(from: string, to: string, lead: string, emphasis: string, frequency: number): Plan {
  return { from: Square.parse(from), to: Square.parse(to), text: `${lead} ${emphasis}`, emphasis, frequency };
}

function rounded(plans: Plan[]): Plan[] {
  return plans.map((idea) => ({ ...idea, frequency: Math.round(idea.frequency * 1000) / 1000 }));
}
