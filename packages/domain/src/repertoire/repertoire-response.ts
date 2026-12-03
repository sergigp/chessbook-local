import { z } from 'zod';
import { Side } from '../chess/side';
import { RepertoireId } from './repertoire-id';

/** A created or updated repertoire. */
export const RepertoireResponse = z.object({
  id: RepertoireId,
  name: z.string(),
  side: Side,
  /** the repertoire's own coverage threshold; absent when it follows the global setting */
  coverageThreshold: z.number().optional(),
});
export type RepertoireResponse = z.infer<typeof RepertoireResponse>;
