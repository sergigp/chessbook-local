import { describe, expect, it } from 'vitest';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { toEpd } from '@chessbook/domain/chess/position';
import { assessPosition } from './position-assessment';

describe('assessPosition', () => {
  it('should say material is level and find nothing at the start position', () => {
    expect([assessPosition(START_EPD, 'white'), assessPosition(START_EPD, 'black')]).toEqual([
      { material: 'Material is level', mine: nothing(), theirs: nothing() },
      { material: 'Material is level', mine: nothing(), theirs: nothing() },
    ]);
  });

  it('should count the material balance from my side', () => {
    const noBlackKnight = epd('r1bqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
    const noWhiteEPawn = epd('rnbqkbnr/pppppppp/8/8/8/8/PPPP1PPP/RNBQKBNR w KQkq -');

    expect([
      assessPosition(noBlackKnight, 'white').material,
      assessPosition(noBlackKnight, 'black').material,
      assessPosition(noWhiteEPawn, 'white').material,
    ]).toEqual([
      'You are up 3 points of material',
      'You are down 3 points of material',
      'You are down 1 point of material',
    ]);
  });

  it('should find passed pawns', () => {
    const { mine, theirs } = assessPosition(epd('4k3/7p/8/3P4/1P6/8/8/4K3 w - -'), 'white');

    expect({ mine: mine.strengths, theirs: theirs.strengths }).toEqual({
      mine: ['Passed pawn on b4', 'Passed pawn on d5'],
      theirs: ['Passed pawn on h7'],
    });
  });

  it('should find doubled, isolated and backward pawns in order', () => {
    const assessment = assessPosition(epd('4k3/1p6/8/4p3/2P1P3/P2P4/P7/4K3 w - -'), 'white');

    expect(assessment).toEqual({
      material: 'You are up 3 points of material',
      mine: {
        strengths: [],
        weaknesses: [
          'Doubled pawns on the a-file',
          'Isolated pawn on a2',
          'Isolated pawn on a3',
          'Backward pawn on d3',
        ],
      },
      theirs: { strengths: [], weaknesses: ['Isolated pawn on b7', 'Isolated pawn on e5'] },
    });
  });

  it('should flag a king still in the centre', () => {
    const noCastling = assessPosition(epd('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - -'), 'white');
    const noBlackQueen = assessPosition(epd('rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - -'), 'white');

    expect([noCastling, noBlackQueen].map(({ mine, theirs }) => [mine.weaknesses, theirs.weaknesses])).toEqual([
      [['King still in the centre'], ['King still in the centre']],
      [[], ['King still in the centre']],
    ]);
  });

  it('should flag a king with few shielding pawns', () => {
    const { mine, theirs } = assessPosition(epd('6k1/5ppp/8/8/8/8/5P2/6K1 w - -'), 'white');

    expect({ mine: mine.weaknesses, theirs: theirs.weaknesses }).toEqual({
      mine: ['Few pawns shielding the king', 'Isolated pawn on f2'],
      theirs: [],
    });
  });

  it('should flag the side at least two minor pieces behind in development', () => {
    const developedBlack = epd('r2qk2r/pppppppp/2nbbn2/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
    const oneBehind = epd('rnbqkb1r/pppppppp/5n2/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');

    expect([
      assessPosition(developedBlack, 'white').mine.weaknesses,
      assessPosition(developedBlack, 'black').theirs.weaknesses,
      assessPosition(developedBlack, 'black').mine.weaknesses,
      assessPosition(oneBehind, 'white').mine.weaknesses,
    ]).toEqual([
      ['Behind in development (4 minor pieces at home)'],
      ['Behind in development (4 minor pieces at home)'],
      [],
      [],
    ]);
  });
});

function nothing() {
  return { strengths: [], weaknesses: [] };
}

function epd(fen: string): Epd {
  const parsed = toEpd(fen);
  if (!parsed) throw new Error(`invalid position ${fen}`);
  return parsed;
}
