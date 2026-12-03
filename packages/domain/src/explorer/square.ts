import { z } from 'zod';

export const Square = z
  .string()
  .regex(/^[a-h][1-8]$/, 'Invalid square')
  .brand('Square');
export type Square = z.infer<typeof Square>;
