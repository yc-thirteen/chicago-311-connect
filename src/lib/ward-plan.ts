/**
 * The ward's 2027 plan: which blocks are funded and whether the plan is published.
 * Shared by the console and the resident app through localStorage (same browser in the demo),
 * until the work_orders and ward_budgets tables exist.
 */
import { useSyncExternalStore } from "react";
import { blockForMarker, type Block } from "./ward";

export type FundedOrder = { blockId: string; amount: number; quantities: Record<string, number> };
export type WardPlan = { funded: FundedOrder[]; published: boolean };

const KEY = "fix311.wardPlan.v1";
const EMPTY: WardPlan = { funded: [], published: false };
let cache: WardPlan | null = null;
const listeners = new Set<() => void>();

function read(): WardPlan {
  if (cache) return cache;
  try {
    cache = { ...EMPTY, ...(JSON.parse(window.localStorage.getItem(KEY) ?? "null") ?? {}) } as WardPlan;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(next: WardPlan) {
  cache = next;
  window.localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function fundBlock(order: FundedOrder) {
  const p = read();
  write({ ...p, funded: [...p.funded.filter((f) => f.blockId !== order.blockId), order] });
}
export function unfundBlock(blockId: string) {
  const p = read();
  write({ ...p, funded: p.funded.filter((f) => f.blockId !== blockId) });
}
export function setPublished(published: boolean) {
  write({ ...read(), published });
}
export function resetPlan() {
  write(EMPTY);
}

export function useWardPlan(): WardPlan {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      // Keep two tabs (console + resident) in sync during the demo.
      const onStorage = (e: StorageEvent) => {
        if (e.key === KEY) {
          cache = null;
          l();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    read,
    () => EMPTY,
  );
}

/**
 * The funded block a resident report belongs to, if any. Funding alone schedules the repair
 * for residents (no separate publish step). Residents see the month and treatment, never dollars.
 */
export function scheduledBlockFor(plan: WardPlan, markerId: string): Block | undefined {
  const block = blockForMarker(markerId);
  return block && plan.funded.some((f) => f.blockId === block.id) ? block : undefined;
}
