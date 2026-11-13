/**
 * "Fill by priority" (SPEC §7.4): greedily add the highest-priority blocks that still fit the
 * budget, until nothing else fits. Pure and deterministic, no AI calls.
 *
 * Block priority (no AI): the block's best report from the public formula (src/lib/priority.ts),
 * urgent first. Blocks with no ranked report fall back to a density score from their report count
 * and wait times: 35 × min(1, reports/20) + 25 × min(1, avg days/30) + 10 × min(1, oldest/60).
 */
import type { Block } from "./ward";
import { totalReports } from "./ward";

export type Candidate = { blockId: string; amount: number; urgent: boolean; score: number };

export function densityScore(b: Pick<Block, "reports" | "avgDaysWaiting" | "oldestDays">): number {
  const total = totalReports(b as Block);
  const oldest = b.oldestDays ?? b.avgDaysWaiting;
  return Math.round(35 * Math.min(1, total / 20) + 25 * Math.min(1, b.avgDaysWaiting / 30) + 10 * Math.min(1, oldest / 60));
}

/** Urgent first, then score, then cheaper first (fits more), then id for stability. */
export function byPriority(a: Candidate, b: Candidate) {
  return Number(b.urgent) - Number(a.urgent) || b.score - a.score || a.amount - b.amount || a.blockId.localeCompare(b.blockId, "en-US");
}

/**
 * Which candidates to add, in order. Skips anything already planned; adds a block only if its
 * amount fits in what's left; keeps going down the list (a cheaper lower-priority block can still
 * fit after a big one doesn't). The total never exceeds the budget.
 */
export function pickFill(candidates: Candidate[], plannedIds: Set<string>, left: number): Candidate[] {
  const out: Candidate[] = [];
  let room = left;
  for (const c of [...candidates].sort(byPriority)) {
    if (plannedIds.has(c.blockId) || c.amount <= 0) continue;
    if (c.amount <= room) {
      out.push(c);
      room -= c.amount;
    }
  }
  return out;
}
