import { describe, expect, it } from 'vitest';
import archive from '../../infrastructure/repositories/__fixtures__/chesscom-archive.json';
import { pliesOf } from './game-plies';

describe('pliesOf', () => {
  it('should read the main line of a chess.com PGN with clock comments', () => {
    const plies = pliesOf(archive.games[2]?.pgn ?? '');

    expect(plies.slice(0, 6).map((ply) => ply.uci)).toEqual(['e2e4', 'c7c5', 'g1f3', 'b8c6', 'f1c4', 'g7g6']);
  });

  it('should stop at the first illegal move', () => {
    expect(pliesOf('1. e4 e5 2. Ke3 Nc6').map((ply) => ply.san)).toEqual(['e4', 'e5']);
  });

  it('should read nothing from an empty PGN', () => {
    expect(pliesOf('')).toEqual([]);
  });
});
