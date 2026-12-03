import { z } from 'zod';

export const PracticeSessionId = z.string().min(1).max(64).brand('PracticeSessionId');
export type PracticeSessionId = z.infer<typeof PracticeSessionId>;
