import { describe, expect, it } from 'vitest';
import { streak } from './daily-activity';

const NOW = new Date('2026-11-30T18:00:00.000Z');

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
});

function day(date: string, movesPracticed = 1) {
  return { date, movesPracticed };
}
