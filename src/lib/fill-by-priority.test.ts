import { describe, expect, it } from "vitest";
import { blockPriority, byPriority, densityScore, HIGH_SCORE, monthKey, pickFill, priorityTier, sortPlanItems, type BlockPriority, type Candidate } from "./fill-by-priority";

const c = (blockId: string, amount: number, score: number, urgent = false): Candidate => ({ blockId, amount, score, urgent });

describe("pickFill", () => {
  it("adds urgent blocks first, then by score", () => {
    const picked = pickFill([c("a", 100, 90), c("b", 100, 40, true), c("c", 100, 60)], new Set(), 1_000);
    expect(picked.map((p) => p.blockId)).toEqual(["b", "a", "c"]);
  });

  it("never exceeds the budget and keeps looking for smaller blocks that fit", () => {
    const picked = pickFill([c("big", 600, 90), c("huge", 900, 80), c("small", 300, 10)], new Set(), 1_000);
    expect(picked.map((p) => p.blockId)).toEqual(["big", "small"]);
    expect(picked.reduce((s, p) => s + p.amount, 0)).toBeLessThanOrEqual(1_000);
  });

  it("skips blocks already in the plan and zero-cost blocks", () => {
    const picked = pickFill([c("a", 100, 90), c("b", 0, 80), c("c", 100, 70)], new Set(["a"]), 1_000);
    expect(picked.map((p) => p.blockId)).toEqual(["c"]);
  });

  it("adds nothing when nothing fits", () => {
    expect(pickFill([c("a", 500, 90)], new Set(), 400)).toEqual([]);
  });

  it("breaks score ties by the cheaper block", () => {
    expect([c("x", 300, 50), c("y", 100, 50)].sort(byPriority).map((p) => p.blockId)).toEqual(["y", "x"]);
  });
});

describe("densityScore", () => {
  it("rises with reports and wait time and is capped at 70", () => {
    expect(densityScore({ reports: { pothole: 1 }, avgDaysWaiting: 1 })).toBeLessThan(densityScore({ reports: { pothole: 15 }, avgDaysWaiting: 20 }));
    expect(densityScore({ reports: { pothole: 99 }, avgDaysWaiting: 99, oldestDays: 999 })).toBe(70);
  });
});

describe("priorityTier", () => {
  it("urgent beats score; high from HIGH_SCORE; otherwise normal", () => {
    expect(priorityTier({ urgent: true, score: 5 })).toBe("urgent");
    expect(priorityTier({ urgent: false, score: HIGH_SCORE })).toBe("high");
    expect(priorityTier({ urgent: false, score: HIGH_SCORE - 1 })).toBe("normal");
    expect(priorityTier(undefined)).toBe("normal");
  });
});

describe("blockPriority", () => {
  const block = { id: "b", reports: { pothole: 1 }, avgDaysWaiting: 1 };
  it("is urgent if any report is urgent and takes the best ranked report's score", () => {
    expect(blockPriority(block, [{ urgent: true, score: 35 }, { urgent: false, score: 20 }])).toEqual({ blockId: "b", urgent: true, score: 35 });
  });
  it("falls back to the density score when there are no reports", () => {
    expect(blockPriority(block, [])).toEqual({ blockId: "b", urgent: false, score: densityScore(block) });
  });
});

describe("sortPlanItems", () => {
  const item = (blockId: string, month: string, amount = 100) => ({ blockId, month, amount });
  const prio = new Map<string, BlockPriority>([
    ["u", { blockId: "u", urgent: true, score: 30 }],
    ["h", { blockId: "h", urgent: false, score: 55 }],
    ["n", { blockId: "n", urgent: false, score: 20 }],
  ]);
  const items = [item("n", "Apr 2027"), item("h", "Jun 2027"), item("x", "May 2027"), item("u", "Aug 2027")];

  it("by priority: urgent, then score, unknown blocks last (the order Fill adds them)", () => {
    expect(sortPlanItems(items, prio, "priority").map((i) => i.blockId)).toEqual(["u", "h", "n", "x"]);
  });

  it("matches the order pickFill adds blocks in", () => {
    const cands: Candidate[] = [...prio.values()].map((p) => ({ ...p, amount: 100 }));
    const picked = pickFill(cands, new Set(), 1_000).map((c) => item(c.blockId, "May 2027"));
    expect(sortPlanItems([...picked].reverse(), prio, "priority").map((i) => i.blockId)).toEqual(picked.map((i) => i.blockId));
  });

  it("by month: calendar order, then priority for the same month", () => {
    const sameMonth = [...items, item("h2", "Apr 2027")];
    const p = new Map(prio).set("h2", { blockId: "h2", urgent: false, score: 60 });
    expect(sortPlanItems(sameMonth, p, "month").map((i) => i.blockId)).toEqual(["h2", "n", "x", "h", "u"]);
  });

  it("does not mutate its input", () => {
    const copy = [...items];
    sortPlanItems(items, prio, "priority");
    expect(items).toEqual(copy);
  });
});

describe("monthKey", () => {
  it("orders month labels across years and puts unknown labels last", () => {
    expect(monthKey("Dec 2027")).toBeLessThan(monthKey("Jan 2028"));
    expect(monthKey("2027")).toBeLessThan(monthKey("Jan 2027"));
    expect(monthKey("someday")).toBe(Number.POSITIVE_INFINITY);
  });
});
