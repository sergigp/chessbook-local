import { describe, expect, it } from 'vitest';
import { formatDueIn } from './due-in';

describe('formatDueIn', () => {
  it('should describe the distance to the due date', () => {
    const now = new Date('2026-11-30T10:00:00.000Z');

    expect(
      [
        '2026-11-30T09:00:00.000Z',
        '2026-11-30T10:20:00.000Z',
        '2026-11-30T11:00:00.000Z',
        '2026-11-30T15:00:00.000Z',
        '2026-12-01T10:00:00.000Z',
        '2026-12-04T09:00:00.000Z',
        'not a date',
        undefined,
      ].map((dueAt) => formatDueIn(dueAt, now)),
    ).toEqual(['now', 'in 20 minutes', 'in 1 hour', 'in 5 hours', 'in 1 day', 'in 4 days', undefined, undefined]);
  });
});
