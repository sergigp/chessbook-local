import { z } from 'zod';
import { Side } from '../chess/side';
import { Gap } from './gap';
import { RepertoireId } from './repertoire-id';
import { RepertoireStats } from './repertoire-stats';

export const RepertoireOverview = z.object({
  id: RepertoireId,
  name: z.string(),
  side: Side,
  /** effective coverage threshold (own, else global) */
  threshold: z.number(),
  /** the repertoire's own threshold; absent when it follows the global setting */
  ownThreshold: z.number().optional(),
  coverage: z.number().optional(),
  mastery: z.number(),
  savedCount: z.number().int(),
  autofilledCount: z.number().int(),
  dueCount: z.number().int(),
  nextDueAt: z.iso.datetime().optional(),
  biggestGap: Gap.optional(),
  stats: RepertoireStats.optional(),
  /** coverage/stats are being recomputed in the background (explorer fetches pending) */
  updating: z.boolean(),
});
export type RepertoireOverview = z.infer<typeof RepertoireOverview>;
