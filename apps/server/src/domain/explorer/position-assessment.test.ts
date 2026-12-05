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

  it('should list the pawns of a file from my own back rank forwards', () => {
    const assessment = assessPosition(epd('4k3/p7/p7/8/8/8/8/4K3 w - -'), 'black');

    expect(assessment).toEqual({
      material: 'You are up 2 points of material',
      mine: {
        strengths: ['Passed pawn on a7', 'Passed pawn on a6'],
        weaknesses: ['Doubled pawns on the a-file', 'Isolated pawn on a7', 'Isolated pawn on a6'],
      },
      theirs: nothing(),
    });
  });

  it('should find a passed pawn if the enemy pawns on adjacent files are level with it or behind it', () => {
    const assessment = assessPosition(epd('4k3/8/8/3Pp3/2p5/8/8/4K3 w - -'), 'white');

    expect(assessment).toEqual({
      material: 'You are down 1 point of material',
      mine: { strengths: ['Passed pawn on d5'], weaknesses: ['Isolated pawn on d5'] },
      theirs: {
        strengths: ['Passed pawn on c4', 'Passed pawn on e5'],
        weaknesses: ['Isolated pawn on c4', 'Isolated pawn on e5'],
      },
    });
  });

  it('should not flag a backward pawn if no enemy pawn on an adjacent file attacks the square in front of it', () => {
    const enemyOnSameFile = assessPosition(epd('4k3/8/8/3p4/2P5/3P4/8/4K3 w - -'), 'white');
    const enemyTooFar = assessPosition(epd('4k3/8/4p3/8/2P5/3P4/8/4K3 w - -'), 'white');

    expect([enemyOnSameFile, enemyTooFar]).toEqual([
      {
        material: 'You are up 1 point of material',
        mine: nothing(),
        theirs: { strengths: [], weaknesses: ['Isolated pawn on d5'] },
      },
      {
        material: 'You are up 1 point of material',
        mine: { strengths: ['Passed pawn on c4'], weaknesses: [] },
        theirs: { strengths: [], weaknesses: ['Isolated pawn on e6'] },
      },
    ]);
  });

  it('should not flag a backward pawn if a neighbour is level with it or behind it', () => {
    const levelNeighbour = assessPosition(epd('4k3/8/8/4p3/8/2PP4/8/4K3 w - -'), 'white');
    const neighbourBehind = assessPosition(epd('4k3/8/8/4p3/2P5/3P4/4P3/4K3 w - -'), 'white');

    expect([levelNeighbour, neighbourBehind]).toEqual([
      {
        material: 'You are up 1 point of material',
        mine: { strengths: ['Passed pawn on c3'], weaknesses: [] },
        theirs: { strengths: [], weaknesses: ['Isolated pawn on e5'] },
      },
      {
        material: 'You are up 2 points of material',
        mine: { strengths: ['Passed pawn on c4'], weaknesses: [] },
        theirs: { strengths: [], weaknesses: ['Isolated pawn on e5'] },
      },
    ]);
  });

  it('should flag a king in the centre if only the other side can still castle', () => {
    const blackCanCastle = assessPosition(epd('r2qk2r/8/8/8/8/8/8/3QK3 w kq -'), 'white');
    const whiteCanCastle = assessPosition(epd('3qk3/8/8/8/8/8/8/R2QK2R w KQ -'), 'white');

    expect([blackCanCastle, whiteCanCastle].map(({ mine, theirs }) => [mine.weaknesses, theirs.weaknesses])).toEqual([
      [['King still in the centre'], []],
      [[], ['King still in the centre']],
    ]);
  });

  it('should not flag a king in the centre if it left its home square', () => {
    const { mine, theirs } = assessPosition(epd('3qk3/8/8/8/8/8/4K3/3Q4 w - -'), 'white');

    expect({ mine: mine.weaknesses, theirs: theirs.weaknesses }).toEqual({
      mine: [],
      theirs: ['King still in the centre'],
    });
  });

  it('should count as shield only the pawns on the king and adjacent files in the two ranks in front of it', () => {
    const twoShieldPawns = assessPosition(epd('6k1/8/8/8/8/6P1/5P2/6K1 w - -'), 'white');
    const pawnTooFarAhead = assessPosition(epd('6k1/8/8/8/7P/8/5P2/6K1 w - -'), 'white');
    const pawnTooFarAside = assessPosition(epd('6k1/8/8/8/8/8/3P1P2/6K1 w - -'), 'white');

    expect([twoShieldPawns, pawnTooFarAhead, pawnTooFarAside].map(({ mine }) => mine.weaknesses)).toEqual([
      [],
      ['Few pawns shielding the king', 'Isolated pawn on f2', 'Isolated pawn on h4'],
      ['Few pawns shielding the king', 'Isolated pawn on d2', 'Isolated pawn on f2'],
    ]);
  });

  it('should flag the side exactly two minor pieces behind in development', () => {
    const twoBehind = epd('r1bqkb1r/pppppppp/2n2n2/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');

    expect([
      assessPosition(twoBehind, 'white').mine.weaknesses,
      assessPosition(twoBehind, 'black').mine.weaknesses,
    ]).toEqual([['Behind in development (4 minor pieces at home)'], []]);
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
