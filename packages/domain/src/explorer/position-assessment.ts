import { z } from 'zod';

export const SideAssessment = z.object({ strengths: z.array(z.string()), weaknesses: z.array(z.string()) });
export type SideAssessment = z.infer<typeof SideAssessment>;

/** A position described from the repertoire side's point of view (rules in the position-explorer spec). */
export const PositionAssessment = z.object({ material: z.string(), mine: SideAssessment, theirs: SideAssessment });
export type PositionAssessment = z.infer<typeof PositionAssessment>;
