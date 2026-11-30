import { z } from 'zod';
import { Side } from '../chess/side';
import { RepertoireId } from './repertoire-id';

export const RepertoireSummary = z.object({
  id: RepertoireId,
  name: z.string(),
  side: Side,
  /** 0..1, undefined while never computed */
  coverage: z.number().optional(),
  /** 0..1 */
  mastery: z.number(),
  savedCount: z.number().int(),
  dueCount: z.number().int(),
});
export type RepertoireSummary = z.infer<typeof RepertoireSummary>;
