import { z } from 'zod';

/** mistake = I deviated; gap = opponent reached a needed position without own move; none = simply left the book. */
export const DeviationKind = z.enum(['mistake', 'gap', 'none']);
export type DeviationKind = z.infer<typeof DeviationKind>;
