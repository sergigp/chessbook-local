import { z } from 'zod';
import { Uci } from './uci';

/** Sequence of moves from the initial position. */
export const Line = z.array(Uci).max(200);
export type Line = z.infer<typeof Line>;

/** `e2e4,e7e5` query param form. Empty string = start position. */
export const LineParam = z
  .string()
  .max(1200)
  .transform((value, ctx) => {
    if (value === '') return [] as Line;
    const parsed = Line.safeParse(value.split(','));
    if (!parsed.success) {
      ctx.addIssue({ code: 'custom', message: 'Invalid line' });
      return z.NEVER;
    }
    return parsed.data;
  });

export function lineToParam(line: Line): string {
  return line.join(',');
}
