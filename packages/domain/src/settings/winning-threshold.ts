import { z } from 'zod';

export const WINNING_THRESHOLDS = [1, 1.5, 2, 2.5, 3] as const;

/** Advantage in pawns, from the repertoire side's point of view, at which a line ends. */
export const WinningThreshold = z.literal(WINNING_THRESHOLDS);
export type WinningThreshold = z.infer<typeof WinningThreshold>;
