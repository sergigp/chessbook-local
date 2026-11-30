import { START_EPD } from '@chessbook/domain/chess/epd';
import { playLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { describe, expect, it } from 'vitest';
import { parsePgnGames } from './parse-pgn-games';
import { pgnGameMoves } from './pgn-game-moves';

describe('pgnGameMoves', () => {
  it('should play the main line before variations', () => {
    const [game] = parsePgnGames('1. e4 c5 (1... e5 2. Nf3) 2. Nf3 *');

    expect(pgnGameMoves(game!, 0)).toEqual({
      moves: [...line(['e2e4', 'c7c5', 'g1f3']), ...line(['e2e4', 'e7e5', 'g1f3']).slice(1)],
      errors: [],
    });
  });

  it('should attach comments to their move', () => {
    const [game] = parsePgnGames('1. e4 { king pawn } { centre } e5 *');
    const [e4, e5] = line(['e2e4', 'e7e5']);

    expect(pgnGameMoves(game!, 0)).toEqual({ moves: [{ ...e4, comment: 'king pawn\ncentre' }, e5], errors: [] });
  });

  it('should skip the rest of a line after an illegal move', () => {
    const [game] = parsePgnGames('[Event "Bad"]\n\n1. e4 e5 (1... Nf3 2. d4) 2. Ke3 Nc6 *');

    expect(pgnGameMoves(game!, 2)).toEqual({
      moves: line(['e2e4', 'e7e5']),
      errors: [
        'Game 3 (Bad): illegal move 2. Ke3, rest of the line skipped',
        'Game 3 (Bad): illegal move 1... Nf3, rest of the line skipped',
      ],
    });
  });

  it('should skip a game set up from another position', () => {
    const [game] = parsePgnGames('[SetUp "1"]\n[FEN "8/8/8/8/8/8/k7/7K w - - 0 1"]\n\n1. Kg2 *');

    expect(pgnGameMoves(game!, 0)).toEqual({
      moves: [],
      errors: ['Game 1: skipped, it does not start from the standard position'],
    });
  });

  it('should accept a fen header with the standard position', () => {
    const [game] = parsePgnGames(`[FEN "${START_EPD} 0 1"]\n\n1. e4 *`);

    expect(pgnGameMoves(game!, 0)).toEqual({ moves: line(['e2e4']), errors: [] });
  });

  it('should skip a game of another variant', () => {
    const [game] = parsePgnGames('[Variant "Atomic"]\n\n1. e4 *');

    expect(pgnGameMoves(game!, 0)).toEqual({ moves: [], errors: ['Game 1: skipped, unsupported variant Atomic'] });
  });
});

function line(ucis: string[]) {
  return (playLine(ucis as Uci[]) ?? []).map((move) => ({ ...move, comment: undefined }));
}
