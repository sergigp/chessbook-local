import type { z } from 'zod';
import { Settings } from './settings';
import { Username } from './username';

/** Partial update; `null` clears an optional username. */
export const SettingsPatch = Settings.partial().extend({
  lichessUsername: Username.nullable().optional(),
  chesscomUsername: Username.nullable().optional(),
});
export type SettingsPatch = z.infer<typeof SettingsPatch>;
