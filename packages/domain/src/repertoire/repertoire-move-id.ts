import { z } from 'zod';

export const RepertoireMoveId = z.string().min(1).max(64).brand('RepertoireMoveId');
export type RepertoireMoveId = z.infer<typeof RepertoireMoveId>;
