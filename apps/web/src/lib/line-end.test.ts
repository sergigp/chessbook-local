import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { LineEnd } from '@chessbook/domain/explorer/line-end';
import { formatAdvantage, lineEndAdvice, lineEndedNote } from './line-end';

const NXE5 = epdAfterLine(['e2e4', 'e7e5', 'g1f3', 'f7f6', 'f3e5'] as Uci[]) as Epd;

describe('lineEndAdvice', () => {
  it('should describe the line end from my side', () => {
    const assessment = {
      material: 'You are up 1 point of material',
      mine: { strengths: [], weaknesses: ['Isolated pawn on a2'] },
      theirs: { strengths: ['Passed pawn on h7'], weaknesses: ['King still in the centre'] },
    };

    expect([
      lineEndAdvice({ ply: 5, evaluation: cp(180, 'd8e7'), assessment }, 'white', NXE5),
      lineEndAdvice({ ply: 5, evaluation: cp(-180), assessment }, 'black', NXE5),
    ]).toEqual([
      {
        title: "You're winning (+1.8): this line can end here",
        bestMove: 'Qe7',
        material: 'You are up 1 point of material',
        sections: [
          { title: 'Your weaknesses', items: ['Isolated pawn on a2'] },
          { title: 'Their strengths', items: ['Passed pawn on h7'] },
          { title: 'Their weaknesses', items: ['King still in the centre'] },
        ],
      },
      {
        title: "You're winning (+1.8): this line can end here",
        bestMove: undefined,
        material: 'You are up 1 point of material',
        sections: [
          { title: 'Your weaknesses', items: ['Isolated pawn on a2'] },
          { title: 'Their strengths', items: ['Passed pawn on h7'] },
          { title: 'Their weaknesses', items: ['King still in the centre'] },
        ],
      },
    ]);
  });

  it('should format a mate for me', () => {
    expect([
      formatAdvantage(mate(3), 'white'),
      formatAdvantage(mate(-3), 'black'),
      formatAdvantage(mate(-2), 'white'),
      formatAdvantage(cp(-40), 'white'),
    ]).toEqual(['#3', '#3', '#-2', '-0.4']);
  });

  it('should give no advice without an assessment', () => {
    const lineEnd: LineEnd = { ply: 5, evaluation: cp(180) };

    expect(lineEndAdvice(lineEnd, 'white', NXE5)).toBeUndefined();
  });
});

describe('lineEndedNote', () => {
  it('should note where the line ended', () => {
    const sans = ['e4', 'e5', 'Nf3', 'f6', 'Nxe5', 'Qe7'];

    expect([
      lineEndedNote({ ply: 5, evaluation: cp(180) }, 'white', sans),
      lineEndedNote({ ply: 4, evaluation: cp(-160) }, 'black', sans),
      lineEndedNote({ ply: 0, evaluation: cp(150) }, 'white', sans),
    ]).toEqual([
      'This line ended after 3.Nxe5 (+1.8). Moves from here are optional.',
      'This line ended after 2…f6 (+1.6). Moves from here are optional.',
      'This line ended at the start position (+1.5). Moves from here are optional.',
    ]);
  });
});

function cp(value: number, bestUci?: string): Evaluation {
  return { cp: value, depth: 30, source: 'cloud', ...(bestUci && { bestUci: bestUci as Uci }) };
}

function mate(value: number): Evaluation {
  return { mate: value, depth: 30, source: 'cloud' };
}
