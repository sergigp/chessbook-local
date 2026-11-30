import { z } from 'zod';

export const RepertoireName = z.string().trim().min(1).max(80);
export type RepertoireName = z.infer<typeof RepertoireName>;
