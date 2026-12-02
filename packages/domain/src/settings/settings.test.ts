import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, Settings, SettingsPatch, Username } from './settings';

describe('Settings', () => {
  it('should accept the defaults, with sound on', () => {
    expect([Settings.safeParse(DEFAULT_SETTINGS).success, DEFAULT_SETTINGS.sound]).toEqual([true, true]);
  });

  it.each([
    ['ratingSystem', ['lichess', 'chesscom', 'fide', 'uscf']],
    ['timeControl', ['bullet', 'blitz', 'rapid', 'classical']],
    ['pauseAfterMove', ['never', 'mistakes', 'always']],
    ['animation', ['none', 'fast', 'normal', 'slow']],
  ])('should accept every %s', (field, values) => {
    expect(values.map((value) => Settings.safeParse({ ...DEFAULT_SETTINGS, [field]: value }).success)).toEqual(
      values.map(() => true),
    );
  });

  it.each([
    ['a rating under 400', { rating: 399 }],
    ['a rating over 3200', { rating: 3201 }],
    ['a daily goal of 0', { dailyGoal: 0 }],
    ['an unknown rating system', { ratingSystem: 'elo' }],
  ])('should reject %s', (_, overrides) => {
    expect(Settings.safeParse({ ...DEFAULT_SETTINGS, ...overrides }).success).toEqual(false);
  });
});

describe('Username', () => {
  it('should trim a username', () => {
    expect(Username.safeParse('  hero_1-2 ')).toEqual({ success: true, data: 'hero_1-2' });
  });

  it.each(['a', 'my name', 'x'.repeat(41), 'héro'])('should reject %s', (value) => {
    expect(Username.safeParse(value).success).toEqual(false);
  });

  it('should explain an invalid character', () => {
    expect(Username.safeParse('my name').error?.issues.map((issue) => issue.message)).toEqual(['Invalid username']);
  });
});

describe('SettingsPatch', () => {
  it('should clear a username with null', () => {
    expect(SettingsPatch.safeParse({ lichessUsername: null })).toEqual({
      success: true,
      data: { lichessUsername: null },
    });
  });
});
