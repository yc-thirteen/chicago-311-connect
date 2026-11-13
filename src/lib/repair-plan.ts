/**
 * Compatibility layer over src/lib/plan-store.ts (the 2027 plan "cart"). Older call sites use
 * these names; new code should use usePlan / addToPlan / scheduledForMarker directly.
 *
 * For residents, a block counts as scheduled only once its plan item is PUBLISHED, so `funded`
 * here lists published items (residents never see in-progress planning or dollars).
 */
import { useMemo } from "react";
import { addToPlan, clearPlan, removeFromPlan, usePlan, type PlanItem } from "./plan-store";
import { BLOCKS, blockForMarker, type Block } from "./blocks";

export type FundedOrder = { blockId: string; amount: number; quantities: Record<string, number> };
export type RepairPlan = { funded: FundedOrder[]; published: boolean };

const toOrder = (i: PlanItem): FundedOrder => ({ blockId: i.blockId, amount: i.amount, quantities: i.quantities });

export function useRepairPlan(): RepairPlan {
  const plan = usePlan();
  return useMemo(() => {
    const published = plan.items.filter((i) => i.status === "published");
    return { funded: published.map(toOrder), published: published.length > 0 };
  }, [plan]);
}

export function fundBlock(order: FundedOrder) {
  addToPlan({ ...order, month: BLOCKS.find((b) => b.id === order.blockId)?.draft.month ?? "2027", variant: "full" });
}
export function unfundBlock(blockId: string) {
  removeFromPlan(blockId);
}
export function resetPlan() {
  clearPlan();
}

/** The published block a resident report belongs to, if any (status only, never dollars). */
export function scheduledBlockFor(plan: RepairPlan, markerId: string): Block | undefined {
  const block = blockForMarker(markerId);
  return block && plan.funded.some((f) => f.blockId === block.id) ? block : undefined;
}
