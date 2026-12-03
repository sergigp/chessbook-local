import { z } from 'zod';
import { CoverageThreshold } from './coverage-threshold';
import { RatingSystem } from './rating-system';
import { TimeControl } from './time-control';
import { PracticeMode } from '../practice/practice-mode';

export const PauseAfterMove = z.enum(['never', 'mistakes', 'always']);
export type PauseAfterMove = z.infer<typeof PauseAfterMove>;

export const AnimationSpeed = z.enum(['none', 'fast', 'normal', 'slow']);
export type AnimationSpeed = z.infer<typeof AnimationSpeed>;

export const Username = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid username');
export type Username = z.infer<typeof Username>;

export const Settings = z.object({
  rating: z.number().int().min(400).max(3200),
  ratingSystem: RatingSystem,
  timeControl: TimeControl,
  coverageThreshold: CoverageThreshold,
  practiceMode: PracticeMode,
  dailyGoal: z.number().int().min(1).max(500),
  pauseAfterMove: PauseAfterMove,
  sound: z.boolean(),
  animation: AnimationSpeed,
  lichessUsername: Username.optional(),
  chesscomUsername: Username.optional(),
  onboarded: z.boolean(),
});
export type Settings = z.infer<typeof Settings>;

/** Partial update; `null` clears an optional username. */
export const SettingsPatch = Settings.partial().extend({
  lichessUsername: Username.nullable().optional(),
  chesscomUsername: Username.nullable().optional(),
});
export type SettingsPatch = z.infer<typeof SettingsPatch>;

export const DEFAULT_SETTINGS: Settings = {
  rating: 1500,
  ratingSystem: 'lichess',
  timeControl: 'blitz',
  coverageThreshold: 1 / 150,
  practiceMode: 'individual',
  dailyGoal: 10,
  pauseAfterMove: 'never',
  sound: true,
  animation: 'normal',
  onboarded: false,
};
