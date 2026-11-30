import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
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
  return { from, to, text: `${lead} ${emphasis}`, emphasis, frequency };
}

function rounded(plans: Plan[]): Plan[] {
  return plans.map((idea) => ({ ...idea, frequency: Math.round(idea.frequency * 1000) / 1000 }));
}
