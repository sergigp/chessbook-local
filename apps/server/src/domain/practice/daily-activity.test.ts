import { afterEach, describe, expect, it } from 'vitest';
import { dayOf, streak } from './daily-activity';

const NOW = new Date('2026-11-30T18:00:00.000Z');
const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

describe('dayOf', () => {
  it('should use the local calendar day west of UTC', () => {
    process.env.TZ = 'America/Los_Angeles';

    expect(dayOf(new Date('2026-12-01T01:00:00.000Z'))).toEqual('2026-11-30');
  });

  it('should use the local calendar day east of UTC', () => {
    process.env.TZ = 'Africa/Cairo';

    expect(dayOf(new Date('2026-11-30T22:30:00.000Z'))).toEqual('2026-12-01');
  });
});

describe('streak', () => {
  it('should count consecutive days up to today', () => {
    expect(streak([day('2026-11-28'), day('2026-11-29'), day('2026-11-30')], NOW)).toEqual(3);
  });

  it('should keep a streak ending yesterday', () => {
    expect(streak([day('2026-11-28'), day('2026-11-29')], NOW)).toEqual(2);
  });

  it('should ignore days without practiced moves', () => {
    expect(streak([day('2026-11-29'), day('2026-11-30', 0)], NOW)).toEqual(1);
  });

  it('should be zero without practice since yesterday', () => {
    expect(streak([day('2026-11-27')], NOW)).toEqual(0);
  });

  it('should keep a streak ending yesterday in a local evening west of UTC', () => {
    process.env.TZ = 'America/Los_Angeles';

    expect(streak([day('2026-11-28')], new Date('2026-11-30T07:30:00.000Z'))).toEqual(1);
  });

  it('should count every day across a DST change', () => {
    process.env.TZ = 'America/Los_Angeles';
    const days = [day('2026-10-30'), day('2026-10-31'), day('2026-11-01')];

    expect(streak(days, new Date('2026-11-02T07:30:00.000Z'))).toEqual(3);
  });
});

function day(date: string, movesPracticed = 1) {
  return { date, movesPracticed };
}
