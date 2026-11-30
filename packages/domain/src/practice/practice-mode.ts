import { z } from 'zod';

export const PracticeMode = z.enum(['individual', 'lines-every-time', 'lines-once-per-session']);
export type PracticeMode = z.infer<typeof PracticeMode>;
