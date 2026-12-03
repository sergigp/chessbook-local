import { describe, expect, it } from 'vitest';
import { lichessAnalysisUrl } from './lichess-analysis';

describe('lichessAnalysisUrl', () => {
  it('should link the position as a FEN with underscores', () => {
    expect(lichessAnalysisUrl('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -')).toEqual(
      'https://lichess.org/analysis/standard/rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR_b_KQkq_-_0_1',
    );
  });
});
