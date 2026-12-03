import { describe, expect, it } from 'vitest';
import { formatDueIn, formatEval, formatIncidence, formatPercent, formatSanLine, moveLabel } from './repertoire-format';

describe('format', () => {
  it('should format percentages', () => {
    expect([formatPercent(0), formatPercent(0.001), formatPercent(0.034), formatPercent(1)]).toEqual([
      '0%',
      '<1%',
      '3%',
      '100%',
    ]);
  });

  it('should format incidences with a decimal when small', () => {
    expect([formatIncidence(0.0004), formatIncidence(0.042), formatIncidence(0.4602)]).toEqual([
      '<0.1%',
      '4.2%',
      '46%',
    ]);
  });

  it('should format engine scores in pawns', () => {
    expect([
      formatEval({ cp: 17 }),
      formatEval({ cp: -120 }),
      formatEval({ cp: 3 }),
      formatEval({ mate: 3 }),
      formatEval({ mate: -2 }),
      formatEval(undefined),
    ]).toEqual(['+0.2', '-1.2', '0.0', '#3', '#-2', '—']);
  });

  it('should label moves with their number', () => {
    expect([moveLabel(0, 'e4'), moveLabel(5, 'Bc5'), formatSanLine(['e4', 'e5', 'Nf3']), formatSanLine([])]).toEqual([
      '1.e4',
      '3…Bc5',
      '1.e4 e5 2.Nf3',
      'Starting position',
    ]);
  });

  it('should describe when the next review is due', () => {
    const now = new Date('2026-11-30T10:00:00Z');
    expect([
      formatDueIn(undefined, now),
      formatDueIn('2026-11-30T09:00:00Z', now),
      formatDueIn('2026-11-30T10:20:00Z', now),
      formatDueIn('2026-11-30T13:00:00Z', now),
      formatDueIn('2026-12-02T10:00:00Z', now),
    ]).toEqual([undefined, 'Due now', 'Due in 20 minutes', 'Due in 3 hours', 'Due in 2 days']);
  });
});
