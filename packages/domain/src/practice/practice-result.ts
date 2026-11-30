import { z } from 'zod';

export const AnswerResult = z.enum(['correct', 'wrong']);
export type AnswerResult = z.infer<typeof AnswerResult>;
