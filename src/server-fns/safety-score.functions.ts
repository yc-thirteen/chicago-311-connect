/**
 * safety-score as a TanStack Start server function (SPEC §7.8). Called once, fire-and-forget,
 * right after a NEW report is saved (src/lib/reports-store.ts); never for a +1. The report text is
 * read from the database row, and a report that already has a score makes no call.
 */
import { createServerFn } from "@tanstack/react-start";
import { SafetyInputSchema } from "@/lib/ai/safety";

export const scoreSafety = createServerFn({ method: "POST" })
  .validator((data: unknown) => SafetyInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { runSafetyScore } = await import("@/lib/ai/safety-score.server");
    return runSafetyScore(data);
  });
