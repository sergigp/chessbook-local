import { z } from 'zod';

export const AnimationSpeed = z.enum(['none', 'fast', 'normal', 'slow']);
export type AnimationSpeed = z.infer<typeof AnimationSpeed>;
