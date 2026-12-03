import { describe, expect, it } from 'vitest';
import { formatEval, formatScore, recordableScore, whiteShare } from './engine-score';

describe('formatScore', () => {
  it('should format centipawns as signed pawns', () => {
    expect([34, -120, 0, 1234, -3].map((cp) => formatScore({ cp }))).toEqual([
      '+0.34',
      '-1.20',
      '0.00',
      '+12.3',
      '-0.03',
    ]);
  });

  it('should format mates', () => {
    expect([formatScore({ mate: 3 }), formatScore({ mate: -2 })]).toEqual(['M3', '-M2']);
  });

  it('should show a dash if the score is unknown', () => {
    expect(formatScore({})).toEqual('–');
  });
});

describe('whiteShare', () => {
  it('should be even for an equal or unknown position', () => {
    expect([whiteShare({ cp: 0 }), whiteShare({})]).toEqual([0.5, 0.5]);
  });

  it('should grow with White advantage and stay inside the bar', () => {
    const shares = [-2000, -300, 0, 300, 2000].map((cp) => whiteShare({ cp }));
    expect(shares.every((share, index) => index === 0 || share > (shares[index - 1] ?? 0))).toEqual(true);
    expect(shares.every((share) => share > 0 && share < 1)).toEqual(true);
  });

  it('should fill the bar for the mating side', () => {
    expect([
      whiteShare({ mate: 2 }),
      whiteShare({ mate: -2 }),
      whiteShare({ mate: -0 }),
      whiteShare({ mate: 0 }),
    ]).toEqual([1, 0, 1, 0]);
  });
});

describe('recordableScore', () => {
  it('should prefer the mate score and skip an unknown score', () => {
    expect([recordableScore({ cp: 30, mate: 2 }), recordableScore({ cp: 30 }), recordableScore({})]).toEqual([
      { mate: 2 },
      { cp: 30 },
      undefined,
    ]);
  });
});

describe('formatEval', () => {
  it('should format engine scores in pawns', () => {
    expect([
      formatEval({ cp: 17 }),
      formatEval({ cp: -120 }),
      formatEval({ cp: 3 }),
      formatEval({ mate: 3 }),
      formatEval({ mate: -2 }),
      formatEval({}),
      formatEval(undefined),
    ]).toEqual(['+0.2', '-1.2', '0.0', '#3', '#-2', '—', '—']);
  });
});
