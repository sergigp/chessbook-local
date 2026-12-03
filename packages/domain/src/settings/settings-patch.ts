import type { z } from 'zod';
import { Settings } from './settings';
import { Username } from './username';

/** Partial update; `null` clears an optional username. */
export const SettingsPatch = Settings.partial().extend({
  lichessUsername: Username.nullable().optional(),
  chesscomUsername: Username.nullable().optional(),
});
/** What a client sends (plain strings and numbers); the server works with the parsed `z.infer` output. */
export type SettingsPatch = z.input<typeof SettingsPatch>;
