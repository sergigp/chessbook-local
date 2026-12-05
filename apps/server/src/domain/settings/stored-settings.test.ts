import { describe, expect, it } from 'vitest';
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
});
