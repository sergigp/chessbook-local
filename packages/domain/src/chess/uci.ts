import { z } from 'zod';

/** Standard UCI move (castling as king two squares, e.g. e1g1). */
export const Uci = z
  .string()
  .regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/, 'Invalid UCI move')
  .brand('Uci');
export type Uci = z.infer<typeof Uci>;
