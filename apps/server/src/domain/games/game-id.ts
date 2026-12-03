import { z } from 'zod';

/** `<source>:<native id>` */
export const GameId = z.string().min(1).max(200).brand('GameId');
export type GameId = z.infer<typeof GameId>;
