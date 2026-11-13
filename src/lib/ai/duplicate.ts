import { z } from 'zod';
export const DuplicateInputSchema = z.object({
  category: z.string().max(64),
  description: z.string().max(500),
  candidate: z.object({ id: z.string().max(100), category: z.string().max(64), description: z.string().max(500) }),
  distance_m: z.number().finite().min(0),
  radius_m: z.number().min(1).max(150),
});
export type DuplicateInput = z.input<typeof DuplicateInputSchema>;
export const DUPLICATE_QUESTION = {
  type: 'noul' as const,
  instructions: 'Do these nearby reports describe the same physical street problem, rather than two separate problems? Use category and descriptions.',
  criteria: { true: 'Same physical problem', false: 'Different problems' },
};
