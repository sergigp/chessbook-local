import { describe, expect, it } from 'vitest';
import { evaluationToRecord, RECORD_DEPTH, type EngineSearch } from './evaluation-to-record';

const EPD = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -';

describe('evaluationToRecord', () => {
  it('should record a finished search deeper than the cached one', () => {
    expect([
      evaluationToRecord(EPD, search({ cp: 34, bestUci: 'e7e5' }), 0),
      evaluationToRecord(EPD, search({ mate: 3, cp: 900 }), RECORD_DEPTH - 1),
    ]).toEqual([
      { epd: EPD, depth: RECORD_DEPTH, score: { cp: 34 }, bestUci: 'e7e5' },
      { epd: EPD, depth: RECORD_DEPTH, score: { mate: 3 }, bestUci: undefined },
    ]);
  });

  it('should skip a search still running, too shallow, no deeper than the cache or without a score', () => {
    expect([
      evaluationToRecord(EPD, search({ cp: 34, thinking: true }), 0),
      evaluationToRecord(EPD, search({ cp: 34, depth: RECORD_DEPTH - 1 }), 0),
      evaluationToRecord(EPD, search({ cp: 34 }), RECORD_DEPTH),
      evaluationToRecord(EPD, search({}), 0),
    ]).toEqual([undefined, undefined, undefined, undefined]);
  });
});

function search(overrides: Partial<EngineSearch>): EngineSearch {
  return { thinking: false, depth: RECORD_DEPTH, ...overrides };
}
