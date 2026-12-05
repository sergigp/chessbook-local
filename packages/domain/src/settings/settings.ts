import { z } from 'zod';
import { CoverageThreshold } from './coverage-threshold';
import { RatingSystem } from './rating-system';
import { TimeControl } from './time-control';
import { AnimationSpeed } from './animation-speed';
import { PauseAfterMove } from './pause-after-move';
import { Theme } from './theme';
import { Username } from './username';
import { WinningThreshold } from './winning-threshold';
import { PracticeMode } from '../practice/practice-mode';

export const Settings = z.object({
  rating: z.number().int().min(400).max(3200),
  ratingSystem: RatingSystem,
  timeControl: TimeControl,
  coverageThreshold: CoverageThreshold,
  winningThreshold: WinningThreshold,
  practiceMode: PracticeMode,
  dailyGoal: z.number().int().min(1).max(500),
  pauseAfterMove: PauseAfterMove,
  sound: z.boolean(),
  animation: AnimationSpeed,
  theme: Theme,
  lichessUsername: Username.optional(),
  chesscomUsername: Username.optional(),
  onboarded: z.boolean(),
});
export type Settings = z.infer<typeof Settings>;

export const DEFAULT_SETTINGS: Settings = Settings.parse({
  rating: 1500,
  ratingSystem: 'lichess',
  timeControl: 'blitz',
  coverageThreshold: 1 / 150,
  winningThreshold: 1.5,
  practiceMode: 'individual',
  dailyGoal: 10,
  pauseAfterMove: 'never',
  sound: true,
  animation: 'normal',
  theme: 'dark',
  onboarded: false,
});
