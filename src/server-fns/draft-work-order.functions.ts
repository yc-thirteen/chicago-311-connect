/**
 * draft-work-order and precompute-drafts as TanStack Start server functions (SPEC §7.3b).
 * Never called on a click: the console calls precomputeDrafts once on first load (see
 * usePrecomputeDrafts in src/lib/drafts.ts); blocks then open from the saved draft instantly.
 */
import { createServerFn } from "@tanstack/react-start";
import { DraftInputSchema } from "@/lib/ai/draft";

export const draftWorkOrder = createServerFn({ method: "POST" })
  .validator((data: unknown) => DraftInputSchema.parse(data))
  .handler(async ({ data }) => {
    const [{ runDraftWorkOrder }, { requestOrigins }] = await Promise.all([
      import("@/lib/ai/draft-work-order.server"),
      import("./origins"),
    ]);
    return runDraftWorkOrder(data, { origins: requestOrigins() });
  });

export const precomputeDrafts = createServerFn({ method: "POST" }).handler(async () => {
  const [{ runPrecomputeDrafts }, { requestOrigins }] = await Promise.all([
    import("@/lib/ai/draft-work-order.server"),
    import("./origins"),
  ]);
  return runPrecomputeDrafts({ origins: requestOrigins() });
});
