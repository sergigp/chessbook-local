import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine, legalUcis, playLine, playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Note } from '@chessbook/domain/repertoire/note';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import fc from 'fast-check';
import { parsePgnGames } from './parse-pgn-games';
import { pgnGameMoves } from './pgn-game-moves';
import { repertoirePgn } from './repertoire-pgn';

const REPERTOIRE_ID = 'rep-1' as RepertoireId;

describe('repertoirePgn', () => {
  it('should write the first created move as main line and the others as variations', () => {
    const moves = movesOf('white', [
      ['e2e4', 'e7e5', 'g1f3'],
      ['e2e4', 'c7c5', 'g1f3'],
      ['e2e4', 'e7e5', 'f1c4'],
    ]);

    expect(repertoirePgn({ name: 'White', moves, notes: [] })).toEqual(
      '[Event "White"]\n[Result "*"]\n\n1. e4 e5 ( 1... c5 2. Nf3 ) 2. Nf3 ( 2. Bc4 ) *\n',
    );
  });

  it('should write notes as comments after their move', () => {
    const moves = movesOf('white', [['e2e4', 'e7e5']]);
    const notes: Note[] = [
      { repertoireId: REPERTOIRE_ID, epd: START_EPD, uci: 'e2e4' as Uci, text: NoteText.parse('Best by test') },
    ];

    expect(repertoirePgn({ name: 'White', moves, notes })).toEqual(
      '[Event "White"]\n[Result "*"]\n\n1. e4 { Best by test } e5 *\n',
    );
  });

  it('should skip disabled moves and their continuations', () => {
    const moves = movesOf('white', [
      ['e2e4', 'e7e5'],
      ['d2d4', 'd7d5'],
    ]).map((move) => (move.uci === 'd2d4' ? { ...move, disabled: true } : move));

    expect(repertoirePgn({ name: 'White', moves, notes: [] })).toEqual('[Event "White"]\n[Result "*"]\n\n1. e4 e5 *\n');
  });

  it('should write continuations of a transposed position only once', () => {
    const moves = movesOf('white', [
      ['g1f3', 'g8f6', 'b1c3', 'd7d5'],
      ['b1c3', 'g8f6', 'g1f3'],
    ]);

    expect(repertoirePgn({ name: 'White', moves, notes: [] })).toEqual(
      '[Event "White"]\n[Result "*"]\n\n1. Nf3 ( 1. Nc3 Nf6 2. Nf3 ) 1... Nf6 2. Nc3 d5 *\n',
    );
  });

  it('should terminate on a repetition cycle', () => {
    const moves = movesOf('white', [['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3']]);

    expect(repertoirePgn({ name: 'Cycle', moves, notes: [] })).toEqual(
      '[Event "Cycle"]\n[Result "*"]\n\n1. Nf3 Nf6 2. Ng1 Ng8 *\n',
    );
  });

  it('should reproduce the same moves once parsed back', () => {
    fc.assert(
      fc.property(fc.array(randomLine(), { maxLength: 8 }), fc.constantFrom<Side>('white', 'black'), (lines, side) => {
        const moves = movesOf(side, lines);

        const pgn = repertoirePgn({ name: 'Round trip', moves, notes: [] });
        const parsed = parsePgnGames(pgn).flatMap((game, index) => pgnGameMoves(game, index).moves);

        const imported = parsed.map((move) => key(move.epdBefore, move.uci, move.side === side));
        expect(new Set(imported)).toEqual(new Set(moves.map((move) => key(move.epd, move.uci, move.mine))));
      }),
      // Each run writes and parses a whole PGN (~7ms, far more under coverage): bounded to stay fast on CI.
      { numRuns: 40 },
    );
  });
});

function movesOf(side: Side, lines: readonly (readonly string[])[]): RepertoireMove[] {
  const moves = lines.flatMap((line) => playLine(line as Uci[]) ?? []);
  const unique = moves.filter(
    (move, index) => moves.findIndex((other) => other.epdBefore === move.epdBefore && other.uci === move.uci) === index,
  );
  return unique.map((move, index) => ({
    id: RepertoireMoveId.parse(`move-${index + 1}`),
    repertoireId: REPERTOIRE_ID,
    epd: move.epdBefore,
    uci: move.uci,
    san: move.san,
    epdAfter: move.epdAfter,
    mine: move.side === side,
    source: 'manual',
    disabled: false,
    createdAt: '2026-11-30T10:00:00.000Z',
  }));
}

function key(epd: Epd, uci: string, mine: boolean): string {
  return `${epd}|${uci}|${mine}`;
}

function randomLine(): fc.Arbitrary<string[]> {
  return fc.array(fc.nat(), { maxLength: 16 }).map((picks) =>
    picks.reduce<string[]>((line, pick) => {
      const epd = epdAfterLine(line as Uci[]) as Epd;
      const moves = legalUcis(epd);
      const uci = moves[pick % Math.max(moves.length, 1)];
      return uci && playUci(epd, uci) ? [...line, uci] : line;
    }, []),
  );
}
