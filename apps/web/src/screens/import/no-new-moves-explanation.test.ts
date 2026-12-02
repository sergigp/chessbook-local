import { describe, expect, it } from 'vitest';
import { noNewMovesExplanation } from './no-new-moves-explanation';

describe('noNewMovesExplanation', () => {
  it('should say every move is known when a pgn import reports no problem', () => {
    expect(
      noNewMovesExplanation({ kind: 'pgn', report: { gamesRead: 1, movesAdded: 0, conflicts: 0, errors: [] } }),
    ).toEqual('Every move in this PGN is already in your repertoire.');
  });

  it('should point to the problems when a pgn import skipped games or lines', () => {
    expect(
      noNewMovesExplanation({
        kind: 'pgn',
        report: { gamesRead: 1, movesAdded: 0, conflicts: 0, errors: ['Game 1: Chess960 is not supported'] },
      }),
    ).toEqual(
      'Every move that could be read is already in your repertoire. The problems below list the games and lines that were skipped.',
    );
  });

  it('should suggest a lower minimum when an import from games adds nothing', () => {
    expect(
      noNewMovesExplanation({
        kind: 'games',
        sync: { fetched: 0, added: 0, mistakes: 0, gaps: 0, errors: [] },
        delta: { added: 0, removed: 0 },
      }),
    ).toEqual('No move reached the minimum number of games. Try a lower minimum.');
  });
});
