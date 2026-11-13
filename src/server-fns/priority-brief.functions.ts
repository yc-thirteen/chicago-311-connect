/**
 * priority-brief as a TanStack Start server function (SPEC §7.8). Only called when City staff
 * press "Why is this urgent?" — never on page load. Prefer getPriorityBrief() from
 * src/lib/ai/client.ts, which checks the local cache first so a repeat click makes no request.
 */
import { createServerFn } from "@tanstack/react-start";
import { PriorityBriefInputSchema } from "@/lib/ai/brief";

export const priorityBrief = createServerFn({ method: "POST" })
  .validator((data: unknown) => PriorityBriefInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { runPriorityBrief } = await import("@/lib/ai/priority-brief.server");
    return runPriorityBrief(data);
  });
