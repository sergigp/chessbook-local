import { z } from 'zod';

export const Side = z.enum(['white', 'black']);
export type Side = z.infer<typeof Side>;

export function opposite(side: Side): Side {
  return side === 'white' ? 'black' : 'white';
}
