import { describe, expect, it } from 'vitest';
import { SettingsPatch } from './settings-patch';

describe('SettingsPatch', () => {
  it('should clear a username with null', () => {
    expect(SettingsPatch.safeParse({ lichessUsername: null })).toEqual({
      success: true,
      data: { lichessUsername: null },
    });
  });
});
