import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
export const testAiCapability = createServerFn({ method: 'POST' })
  .inputValidator(input => z.object({ job: z.enum(['analyze-photo', 'duplicate-check', 'safety-score', 'voice-report', 'verify-photo', 'draft-work-order', 'city-report', 'priority-brief']) }).parse(input))
  .handler(async ({ data }) => {
    const { getRequestUrl } = await import('@tanstack/react-start/server');
    const { runAiCapabilityTest } = await import('@/lib/ai/test.server');
    return runAiCapabilityTest(data.job, getRequestUrl().origin);
  });
