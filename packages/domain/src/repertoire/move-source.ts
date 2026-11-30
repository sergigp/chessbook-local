import { z } from 'zod';

export const MoveSource = z.enum(['manual', 'autofill', 'import']);
export type MoveSource = z.infer<typeof MoveSource>;
