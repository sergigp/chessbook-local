import { z } from 'zod';

export const Username = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid username')
  .brand('Username');
export type Username = z.infer<typeof Username>;
