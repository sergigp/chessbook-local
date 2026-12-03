import type { z } from 'zod';
import { DEFAULT_SETTINGS, Settings } from '@chessbook/domain/settings/settings';

/** The settings as stored: a field that was never saved (or added after the save) is missing. */
export const StoredSettings = Settings.partial();
export type StoredSettings = z.infer<typeof StoredSettings>;

/** The stored settings, with the default for every missing field. */
export function settingsOrDefaults(stored: StoredSettings): Settings {
  return { ...DEFAULT_SETTINGS, ...definedFields(stored) };
}

function definedFields(stored: StoredSettings): Partial<Settings> {
  return Object.fromEntries(Object.entries(stored).filter(([, value]) => value !== undefined));
}
