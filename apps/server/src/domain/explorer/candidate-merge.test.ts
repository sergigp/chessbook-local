import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine, legalUcis } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import { totalGames, type Results } from '@chessbook/domain/explorer/results';
import { mergeCandidates } from './candidate-merge';
import type { ExplorerPosition } from './explorer-position';

const OPEN_GAME = epdAfterLine(['e2e4', 'e7e5'] as Uci[]) as Epd;

describe('candidate merge', () => {
  it('should merge band, masters and saved moves with their statistics', () => {
    const lichess = position([
      ['g1f3', 'Nf3', { white: 30, draws: 10, black: 20 }],
      ['f1c4', 'Bc4', { white: 20, draws: 0, black: 20 }],
    ]);
    const masters = position([
      ['g1f3', 'Nf3', { white: 8, draws: 8, black: 4 }],
      ['f2f4', 'f4', { white: 2, draws: 1, black: 2 }],
    ]);

    const merged = mergeCandidates({
      epd: OPEN_GAME,
      mover: 'white',
      lichess,
      masters,
      savedUcis: ['g1f3', 'b1c3'] as Uci[],
    });

    expect(
      merged.map((move) => [
        move.san,
        move.games,
        move.moveProbability,
        move.masterGames,
        move.masterShare,
        move.peerScore,
        move.inRepertoire,
      ]),
    ).toEqual([
      ['Nf3', 60, 0.6, 20, 0.8, 35 / 60, true],
      ['Bc4', 40, 0.4, 0, 0, 0.5, false],
      ['f4', 0, 0, 5, 0.2, undefined, false],
      ['Nc3', 0, 0, 0, 0, undefined, true],
    ]);
  });

  it('should score peer results for the side that moves', () => {
    const lichess = position([['b8c6', 'Nc6', { white: 30, draws: 10, black: 60 }]]);
    const afterNf3 = epdAfterLine(['e2e4', 'e7e5', 'g1f3'] as Uci[]) as Epd;

    const [nc6] = mergeCandidates({ epd: afterNf3, mover: 'black', lichess, savedUcis: [] });

    expect(nc6?.peerScore).toEqual(0.65);
  });

  it('should keep every saved move once and only legal moves', () => {
    const legal = legalUcis(OPEN_GAME);
    fc.assert(
      fc.property(
        fc.subarray(legal),
        fc.subarray(legal),
        fc.subarray(legal),
        fc.array(fc.nat({ max: 1000 }), { minLength: legal.length, maxLength: legal.length }),
        (band, master, saved, games) => {
          const toPosition = (ucis: Uci[]) =>
            position(ucis.map((uci) => [uci, 'x', { white: games[legal.indexOf(uci)] ?? 0, draws: 1, black: 0 }]));
          const merged = mergeCandidates({
            epd: OPEN_GAME,
            mover: 'white',
            lichess: toPosition(band),
            masters: toPosition(master),
            savedUcis: saved,
          });
          const ucis = merged.map((move) => move.uci);
          expect(new Set(ucis).size).toEqual(ucis.length);
          expect(saved.every((uci) => ucis.includes(uci))).toBe(true);
          expect(
            merged
              .filter((move) => move.inRepertoire)
              .map((move) => move.uci)
              .toSorted(),
          ).toEqual(saved.toSorted());
          expect(merged.reduce((sum, move) => sum + move.moveProbability, 0)).toBeLessThanOrEqual(1 + 1e-9);
        },
      ),
    );
  });
});

function position(moves: [string, string, Results][]): ExplorerPosition {
  const results = moves.reduce<Results>(
    (sum, [, , move]) => ({
      white: sum.white + move.white,
      draws: sum.draws + move.draws,
      black: sum.black + move.black,
    }),
    { white: 0, draws: 0, black: 0 },
  );
  return {
    results,
    moves: moves
      .filter(([, , move]) => totalGames(move) > 0)
      .map(([uci, san, move]) => ({ uci: uci as Uci, san: san as San, results: move })),
    topGames: [],
  };
}
