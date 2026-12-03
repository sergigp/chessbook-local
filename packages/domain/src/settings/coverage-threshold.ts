import { z } from 'zod';

/** Minimum probability of reaching a position for it to need an answer (1/150 = Standard). */
export const CoverageThreshold = z.number().gt(0).max(0.1).brand('CoverageThreshold');
export type CoverageThreshold = z.infer<typeof CoverageThreshold>;

export const COVERAGE_PRESETS = [
  { name: 'Standard', oneIn: 150 },
  { name: 'Advanced', oneIn: 200 },
  { name: 'Tournament ready', oneIn: 300 },
  { name: 'Bulletproof', oneIn: 400 },
  { name: 'Expert', oneIn: 600 },
  { name: 'Encyclopedic', oneIn: 1000 },
] as const;
