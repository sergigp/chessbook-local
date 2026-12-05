import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { settingsOrDefaults, StoredSettings } from './stored-settings';

describe('settingsOrDefaults', () => {
  it('should fill a missing theme with the dark default', () => {
    const stored = StoredSettings.parse({
      rating: 1800,
      ratingSystem: 'chesscom',
      timeControl: 'rapid',
      coverageThreshold: 1 / 100,
      practiceMode: 'lines-every-time',
      dailyGoal: 20,
      pauseAfterMove: 'mistakes',
      sound: false,
      animation: 'slow',
      onboarded: true,
    });

    expect(settingsOrDefaults(stored)).toEqual({ ...stored, theme: 'dark', winningThreshold: 1.5 });
  });

  it('should fill a missing winning threshold with the default', () => {
    const stored = StoredSettings.parse({ rating: 1800, theme: 'light', onboarded: true });

    expect(settingsOrDefaults(stored)).toEqual({
      ...DEFAULT_SETTINGS,
      rating: 1800,
      theme: 'light',
      onboarded: true,
      winningThreshold: 1.5,
    });
  });
});
