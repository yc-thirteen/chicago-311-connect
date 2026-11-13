/**
 * "Fill by priority" (SPEC §7.4): greedily add the highest-priority blocks that still fit the
 * budget, until nothing else fits. Pure and deterministic, no AI calls.
 *
 * Block priority (no AI): the block's best report from the public formula (src/lib/priority.ts),
 * urgent first. Blocks with no ranked report fall back to a density score from their report count
 * and wait times: 35 × min(1, reports/20) + 25 × min(1, avg days/30) + 10 × min(1, oldest/60).
 */
import type { Block } from "./blocks";
import { totalReports } from "./blocks";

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

// ---------------------------------------------------------------------------
// Plan list priority (dots + "By priority" sort). Same block priority as Fill, so a fill shows up
// in the list in the order it was added.
// ---------------------------------------------------------------------------

export type BlockPriority = { blockId: string; urgent: boolean; score: number };
export type PriorityTier = "urgent" | "high" | "normal";

/**
 * "High" = block priority score of 40 or more out of 100 (the formula has no named tier besides
 * Urgent). 40 needs at least two strong signals under the default weights: one maxed component is
 * 30 at most.
 */
export const HIGH_SCORE = 40;

export function priorityTier(p: Pick<BlockPriority, "urgent" | "score"> | undefined): PriorityTier {
  if (!p) return "normal";
  return p.urgent ? "urgent" : p.score >= HIGH_SCORE ? "high" : "normal";
}

/**
 * A block's priority from its reports, already ranked by rankReports (best first): urgent if any
 * report is urgent; score = the best report's score, or the density score when that is higher.
 */
export function blockPriority(
  b: Pick<Block, "id" | "reports" | "avgDaysWaiting" | "oldestDays">,
  rankedInBlock: { urgent: boolean; score: number }[],
): BlockPriority {
  return { blockId: b.id, urgent: rankedInBlock.some((r) => r.urgent), score: Math.max(rankedInBlock[0]?.score ?? 0, densityScore(b)) };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "May 2027" → sortable number; a bare year sorts before its months; unknown labels sort last. */
export function monthKey(label: string): number {
  const year = Number(label.match(/\b(\d{4})\b/)?.[1] ?? NaN);
  if (!Number.isFinite(year)) return Number.POSITIVE_INFINITY;
  const m = MONTHS.findIndex((x) => label.toLowerCase().includes(x));
  return year * 13 + (m + 1);
}

export type PlanSort = "priority" | "month";

/**
 * Plan rows in display order. "priority" = byPriority (the order Fill adds them); "month" = by
 * scheduled month, then priority. Items without a known priority sort after known ones.
 */
export function sortPlanItems<T extends { blockId: string; amount: number; month: string }>(
  items: T[],
  priorities: Map<string, BlockPriority>,
  by: PlanSort,
): T[] {
  const cand = (i: T): Candidate => {
    const p = priorities.get(i.blockId);
    return { blockId: i.blockId, amount: i.amount, urgent: p?.urgent ?? false, score: p?.score ?? -1 };
  };
  const prio = (a: T, b: T) => byPriority(cand(a), cand(b));
  return [...items].sort(by === "month" ? (a, b) => monthKey(a.month) - monthKey(b.month) || prio(a, b) : prio);
}
