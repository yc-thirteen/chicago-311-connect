import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { BLOCKS } from "./blocks";
import { generateRepairHistory } from "./repair-history-seed";
import type { CompletedRepair } from "./repair-history";
import {
  calibrationFor,
  formatCostRange,
  formatTime,
  inputForBlock,
  monthFromLabel,
  predictRepair,
  seasonOf,
} from "./prediction";

const history = generateRepairHistory();
const hero = BLOCKS.find((b) => b.id === "b-woodlawn-5800")!;

describe("inputForBlock", () => {
  it("maps demo blocks to a type and a size in the history's units", () => {
    expect(inputForBlock(hero)).toEqual({
      type: "road",
      size: 2_000,
      month: 5,
      location: "S Woodlawn Ave, 58th–59th",
    });
    expect(inputForBlock(hero, "patch")).toMatchObject({ type: "road", size: 50 });
    const ramps = BLOCKS.find((b) => b.draft.treatment === "ramps")!;
    expect(inputForBlock(ramps)).toMatchObject({ type: "sidewalks", size: 700, month: 7 });
    expect(monthFromLabel("Oct 2027")).toBe(10);
    expect(monthFromLabel("2027")).toBeUndefined();
    expect(seasonOf(1)).toBe("winter");
  });
});

describe("predictRepair", () => {
  it("predicts the hero block from similar past repairs", () => {
    const p = predictRepair(inputForBlock(hero), history);
    expect(p.matches).toBeGreaterThanOrEqual(15);
    expect(p.matches).toBeLessThanOrEqual(25);
    expect(p.costLow).toBeLessThanOrEqual(p.costMid);
    expect(p.costMid).toBeLessThanOrEqual(p.costHigh);
    expect(p.costMid).toBeGreaterThan(90_000);
    expect(p.costMid).toBeLessThan(130_000);
    for (const v of [p.costLow, p.costMid, p.costHigh]) expect(v % 1_000).toBe(0);
    expect(p.daysOnSiteLow).toBeLessThanOrEqual(p.daysOnSite);
    expect(p.daysOnSite).toBeLessThanOrEqual(p.daysOnSiteHigh);
    expect(p.workingDaysTotal).toBeGreaterThan(p.daysOnSite);
    expect(p.basis).toBe(
      `Based on ${p.matches} similar past repairs (same type, similar size, same season)`,
    );
    expect(formatCostRange(p)).toMatch(/^\$\d+K–\$\d+K$/);
    expect(formatTime(p)).toMatch(/days? on site, \d+ working days total/);
  });

  it("returns the 3 most similar past jobs: same type, similar size", () => {
    const p = predictRepair({ type: "road", size: 2_000, month: 5 }, history);
    expect(p.similar).toHaveLength(3);
    for (const r of p.similar) {
      expect(r.type).toBe("road");
      expect(r.size).toBeGreaterThan(1_300);
      expect(r.size).toBeLessThan(3_000);
    }
    const lights = predictRepair({ type: "streetlights", size: 3, month: 1 }, history);
    expect(lights.similar.every((r) => r.type === "streetlights")).toBe(true);
  });

  it("is deterministic and memoized per history", () => {
    const a = predictRepair({ type: "trees", size: 4, month: 11 }, history);
    expect(predictRepair({ type: "trees", size: 4, month: 11 }, history)).toBe(a);
    expect(predictRepair({ type: "trees", size: 4, month: 11 }, generateRepairHistory())).toEqual(
      a,
    );
  });

  it("scales with size and with season (winter road work costs more)", () => {
    const small = predictRepair({ type: "road", size: 1_500, month: 6 }, history);
    const big = predictRepair({ type: "road", size: 6_000, month: 6 }, history);
    expect(big.costMid).toBeGreaterThan(small.costMid * 3);
    const winter = predictRepair({ type: "road", size: 2_500, month: 1 }, history);
    const summer = predictRepair({ type: "road", size: 2_500, month: 7 }, history);
    expect(winter.costMid).toBeGreaterThan(summer.costMid);
  });

  it("applies the calibration factor (recent actual ÷ predicted for the type)", () => {
    expect(calibrationFor("road", history)).toBeGreaterThan(0.85);
    expect(calibrationFor("road", history)).toBeLessThan(1.15);
    // 20 fresh jobs that all came in 25% over their prediction push the factor to 1.25.
    const over: CompletedRepair[] = history
      .filter((r) => r.type === "road")
      .slice(-20)
      .map((r, i) => ({
        ...r,
        id: `x-${i}`,
        completedOn: "2026-11-13",
        predictedCost: r.actualCost / 1.25,
      }));
    const shifted = [...history, ...over];
    expect(calibrationFor("road", shifted)).toBe(1.25);
    const input = { type: "road" as const, size: 50, month: 4 };
    const base = predictRepair(input, history);
    const p = predictRepair(input, shifted);
    expect(p.calibration).toBe(1.25);
    expect(p.costMid).toBeGreaterThanOrEqual(base.costMid);
    const big = { type: "road" as const, size: 2_000, month: 5 };
    expect(predictRepair(big, shifted).costMid).toBeGreaterThan(
      predictRepair(big, history).costMid * 1.1,
    );
  });

  it("re-predicts when a repair is completed (the new job becomes a neighbor)", () => {
    const input = { type: "road" as const, size: 2_000, month: 11 };
    const before = predictRepair(input, history);
    const done: CompletedRepair = {
      ...before.similar[0]!,
      id: "demo-1",
      origin: "demo",
      size: 2_000,
      completedOn: "2026-11-13",
      actualCost: 180_000,
      predictedCost: before.costMid,
    };
    const after = predictRepair(input, [...history, done]);
    expect(after.similar[0]!.id).toBe("demo-1");
    expect(after).not.toEqual(before);
  });

  it("falls back to a unit-cost estimate with no history", () => {
    const p = predictRepair({ type: "sidewalks", size: 500, month: 6 }, []);
    expect(p.matches).toBe(0);
    expect(p.confidence).toBe("low");
    expect(p.costMid).toBe(9_000);
  });
});
