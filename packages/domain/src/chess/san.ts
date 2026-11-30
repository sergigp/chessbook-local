import { z } from 'zod';

export const San = z.string().min(2).max(10).brand('San');
export type San = z.infer<typeof San>;
