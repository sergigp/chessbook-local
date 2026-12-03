import { z } from 'zod';

export const PauseAfterMove = z.enum(['never', 'mistakes', 'always']);
export type PauseAfterMove = z.infer<typeof PauseAfterMove>;
