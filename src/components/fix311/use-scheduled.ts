/**
 * Public repair schedule for a report's block: "Scheduled by the City · Apr 2027 · predicted $112K".
 * Only once the City PUBLISHES its schedule (SPEC §7.4). Repair costs and timelines are public:
 * the month comes from the published plan item, the cost from that item's predicted amount.
 * Reads the shared plan store, which syncs live across tabs (and via Supabase once applied).
 */
import { scheduledForMarker, usePlan, type Plan } from "@/lib/plan-store";
import { blockForMarker } from "@/lib/blocks";
import { formatCostRange } from "@/lib/prediction";

export type Scheduled = {
  month: string;
  treatmentLabel: string;
  daysOnSite: number;
  /** Predicted cost in dollars from the published plan item (null when unknown). */
  cost: number | null;
  /** "$112K" (en-US), or null. */
  costLabel: string | null;
};

/** Pure (exported for tests): the published schedule of a marker's block, or null. */
export function scheduledFromPlan(plan: Plan, markerId: string): Scheduled | null {
  const s = scheduledForMarker(plan, markerId);
  if (!s) return null;
  const block = blockForMarker(markerId);
  const item = block ? plan.items.find((i) => i.blockId === block.id && i.status === "published") : undefined;
  const cost = item && Number.isFinite(item.amount) && item.amount > 0 ? item.amount : null;
  return {
    ...s,
    daysOnSite: block?.draft.daysOnSite ?? 1,
    cost,
    costLabel: cost === null ? null : formatCostRange({ costLow: cost, costHigh: cost }),
  };
}

/** "Scheduled by the City · Apr 2027 · predicted $112K" (cost part only when known). */
export function scheduledLine(s: Pick<Scheduled, "month" | "costLabel">): string {
  return `Scheduled by the City · ${s.month}${s.costLabel ? ` · predicted ${s.costLabel}` : ""}`;
}

/** The City's message on the report once it's scheduled. */
export function scheduledMessage(s: Pick<Scheduled, "month" | "costLabel">): string {
  return `The City scheduled this repair for ${s.month}.${s.costLabel ? ` Predicted cost: ${s.costLabel}.` : ""}`;
}

export function useScheduledForMarker(markerId: string | undefined): Scheduled | null {
  const plan = usePlan();
  if (!markerId) return null;
  return scheduledFromPlan(plan, markerId);
}
