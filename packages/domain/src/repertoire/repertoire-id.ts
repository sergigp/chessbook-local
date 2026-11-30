import { z } from 'zod';

export const RepertoireId = z.string().min(1).max(64).brand('RepertoireId');
export type RepertoireId = z.infer<typeof RepertoireId>;
