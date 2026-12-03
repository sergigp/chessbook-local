import { z } from 'zod';

/** How well a move was recalled: Good (first try), Hard (one mistake or opening hint), Again (revealed or ≥2 mistakes). */
export const SrsGrade = z.enum(['again', 'hard', 'good']);
export type SrsGrade = z.infer<typeof SrsGrade>;
