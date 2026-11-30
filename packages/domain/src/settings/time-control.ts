import { z } from 'zod';

export const TimeControl = z.enum(['bullet', 'blitz', 'rapid', 'classical']);
export type TimeControl = z.infer<typeof TimeControl>;
