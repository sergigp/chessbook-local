import { z } from 'zod';

/** dubious = ?! , mistake = ? , hidden-gem = rare move with a notably high peer score */
export const Badge = z.enum(['dubious', 'mistake', 'hidden-gem']);
export type Badge = z.infer<typeof Badge>;
