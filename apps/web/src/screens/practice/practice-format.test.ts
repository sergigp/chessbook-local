import { describe, expect, it } from 'vitest';
import { formatDueIn, formatPercent, promptText } from './practice-format';

describe('promptText', () => {
  it('should ask for the first move until the user has played one', () => {
    expect([promptText(0, 'white'), promptText(2, 'white'), promptText(1, 'black'), promptText(3, 'black')]).toEqual([
      'Play your first move on the board.',
      'Play the correct move on the board.',
      'Play your first move on the board.',
      'Play the correct move on the board.',
    ]);
  });
});

describe('formatDueIn', () => {
  const now = new Date('2026-11-30T10:00:00.000Z');

  it('should describe the distance to the due date', () => {
    expect(
      [
        '2026-11-30T09:00:00.000Z',
        '2026-11-30T10:20:00.000Z',
        '2026-11-30T11:00:00.000Z',
        '2026-11-30T15:00:00.000Z',
        '2026-12-01T10:00:00.000Z',
        '2026-12-04T09:00:00.000Z',
        undefined,
      ].map((dueAt) => formatDueIn(dueAt, now)),
    ).toEqual(['now', 'in 20 minutes', 'in 1 hour', 'in 5 hours', 'in 1 day', 'in 4 days', undefined]);
  });
});

describe('formatPercent', () => {
  it('should round and clamp', () => {
    expect([formatPercent(0.734), formatPercent(1.2), formatPercent(-1)]).toEqual(['73%', '100%', '0%']);
  });
});
