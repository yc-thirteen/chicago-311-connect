import { describe, expect, it } from "vitest";
import { byPriority, densityScore, pickFill, type Candidate } from "./fill-by-priority";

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
