import { createServerFn } from '@tanstack/react-start';
import { DuplicateInputSchema } from '@/lib/ai/duplicate';
export const checkDuplicate = createServerFn({ method: 'POST' })
  .inputValidator(input => DuplicateInputSchema.parse(input))
  .handler(async ({ data }) => {
    const { runDuplicateCheck } = await import('@/lib/ai/duplicate.server');
    return runDuplicateCheck(data);
  });
