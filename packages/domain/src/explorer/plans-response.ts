import { z } from 'zod';
import { Plan } from './plan';

export const PlansResponse = z.object({
  plans: z.array(Plan),
  /** the network budget ran out: plans come from the cached part of the line while the rest keeps loading */
  pending: z.boolean(),
});
export type PlansResponse = z.infer<typeof PlansResponse>;
