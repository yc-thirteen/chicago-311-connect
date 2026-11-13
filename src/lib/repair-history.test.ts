import { describe, expect, it, beforeEach, vi } from "vitest";

// No database in tests: the store falls back to seed + local demo completions.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      throw new Error("no database in tests");
    },
  },
}));

import {
  generateRepairHistory,
  SEED_END,
  SEED_JOBS,
  workingDaysBetween,
} from "./repair-history-seed";
import {
  accuracyByQuarter,
  addCompletedRepair,
  clearDemoCompletions,
  getRepairHistory,
  getSeedHistory,
  quarterOf,
  type CompletedRepair,
} from "./repair-history";

describe("repair history seed", () => {
  it("is deterministic: same seed, same rows", () => {
    expect(generateRepairHistory()).toEqual(generateRepairHistory());
    expect(JSON.stringify(generateRepairHistory(7))).toBe(JSON.stringify(generateRepairHistory(7)));
    expect(generateRepairHistory(7)).not.toEqual(generateRepairHistory(8));
  });

  it("has ~400 sane, Simulated rows across all 4 types, oldest first", () => {
    const h = generateRepairHistory();
    expect(h).toHaveLength(SEED_JOBS);
    expect(new Set(h.map((r) => r.id)).size).toBe(h.length);
    expect(new Set(h.map((r) => r.type))).toEqual(
      new Set(["road", "streetlights", "trees", "sidewalks"]),
    );
    for (let i = 1; i < h.length; i++)
      expect(h[i]!.completedOn >= h[i - 1]!.completedOn).toBe(true);
    for (const r of h) {
      expect(r.origin).toBe("seed");
      expect(r.reportedOn <= r.startedOn && r.startedOn <= r.completedOn).toBe(true);
      expect(r.completedOn >= "2024-01-01" && r.completedOn <= SEED_END).toBe(true);
      expect(r.actualCost).toBeGreaterThan(0);
      expect(r.predictedCost).toBeGreaterThan(0);
      expect(r.actualDays).toBeGreaterThanOrEqual(1);
      expect(workingDaysBetween(r.startedOn, r.completedOn)).toBeGreaterThanOrEqual(
        Math.floor(r.actualDays),
      );
      if (r.verifiedByResidents) expect(r.verifiedOn! > r.completedOn).toBe(true);
      else expect(r.verifiedOn).toBeUndefined();
      expect(r.lat).toBeGreaterThan(41.77);
      expect(r.lat).toBeLessThan(41.81);
      expect(r.lng).toBeGreaterThan(-87.61);
      expect(r.lng).toBeLessThan(-87.58);
    }
  });

  it("repeats some places 3+ times (repeat locations) and keeps the hero block's 4 patches", () => {
    const h = generateRepairHistory();
    const counts = new Map<string, number>();
    for (const r of h) counts.set(r.areaId, (counts.get(r.areaId) ?? 0) + 1);
    expect([...counts.values()].filter((n) => n >= 3).length).toBeGreaterThan(20);
    const hero = h.filter((r) => r.areaId === "b-woodlawn-5800" && r.type === "road");
    expect(hero).toHaveLength(4);
    expect(hero.every((r) => "patch" in r.quantities)).toBe(true);
  });

  it("winter road jobs cost more per sq yd and take longer", () => {
    const resurf = generateRepairHistory().filter(
      (r) => r.type === "road" && "overlay" in r.quantities,
    );
    const winter = (r: CompletedRepair) =>
      [12, 1, 2, 3].includes(Number(r.completedOn.slice(5, 7)));
    const rate = (rs: CompletedRepair[]) =>
      rs.reduce((s, r) => s + r.actualCost / r.size, 0) / rs.length;
    const w = resurf.filter(winter);
    const s = resurf.filter((r) => !winter(r));
    expect(w.length).toBeGreaterThan(0);
    expect(rate(w)).toBeGreaterThan(rate(s) * 1.05);
  });
});

describe("accuracyByQuarter", () => {
  it("is computed from the rows", () => {
    const rows = [
      {
        completedOn: "2025-02-01",
        predictedCost: 90,
        actualCost: 100,
        predictedDays: 2,
        actualDays: 2,
      },
      {
        completedOn: "2025-03-30",
        predictedCost: 130,
        actualCost: 100,
        predictedDays: 3,
        actualDays: 2,
      },
      {
        completedOn: "2025-04-01",
        predictedCost: 100,
        actualCost: 100,
        predictedDays: 1,
        actualDays: 1,
      },
    ] as CompletedRepair[];
    expect(accuracyByQuarter(rows)).toEqual([
      { quarter: "2025 Q1", costErrorPct: 20, timeErrorPct: 25, jobs: 2 },
      { quarter: "2025 Q2", costErrorPct: 0, timeErrorPct: 0, jobs: 1 },
    ]);
    expect(quarterOf("2026-11-12")).toBe("2026 Q4");
  });

  it("shows prediction error shrinking over time (2024 Q1 ~25–30% → 2026 Q4 ~8–12%)", () => {
    const q = accuracyByQuarter(generateRepairHistory());
    expect(q[0]!.quarter).toBe("2024 Q1");
    expect(q.at(-1)!.quarter).toBe("2026 Q4");
    expect(q[0]!.costErrorPct).toBeGreaterThanOrEqual(24);
    expect(q[0]!.costErrorPct).toBeLessThanOrEqual(32);
    expect(q.at(-1)!.costErrorPct).toBeLessThanOrEqual(12);
    expect(q.at(-1)!.timeErrorPct).toBeLessThan(q[0]!.timeErrorPct / 2);
    const year = (y: string, k: "costErrorPct" | "timeErrorPct") => {
      const rows = q.filter((x) => x.quarter.startsWith(y));
      return rows.reduce((s, x) => s + x[k], 0) / rows.length;
    };
    for (const k of ["costErrorPct", "timeErrorPct"] as const) {
      expect(year("2025", k)).toBeLessThan(year("2024", k));
      expect(year("2026", k)).toBeLessThan(year("2025", k));
    }
  });
});

describe("store", () => {
  beforeEach(() => {
    // Node's experimental global localStorage shadows jsdom's: use an in-memory Storage.
    const m = new Map<string, string>();
    const storage = {
      get length() {
        return m.size;
      },
      clear: () => m.clear(),
      getItem: (k: string) => m.get(k) ?? null,
      key: (i: number) => [...m.keys()][i] ?? null,
      removeItem: (k: string) => void m.delete(k),
      setItem: (k: string, v: string) => void m.set(k, String(v)),
    } satisfies Storage;
    Object.defineProperty(window, "localStorage", { configurable: true, value: storage });
    clearDemoCompletions();
  });

  it("returns the seed, then adds demo completions (persisted locally)", () => {
    expect(getRepairHistory()).toBe(getSeedHistory());
    const seed = getSeedHistory()[0]!;
    const { id: _id, origin: _o, ...rest } = seed;
    const added = addCompletedRepair({ ...rest, completedOn: "2026-11-13", actualCost: 123_000 });
    expect(added.origin).toBe("demo");
    const h = getRepairHistory();
    expect(h).toHaveLength(SEED_JOBS + 1);
    expect(h.at(-1)!.id).toBe(added.id);
    expect(JSON.parse(window.localStorage.getItem("fix311.repairHistory.demo.v1")!)).toHaveLength(
      1,
    );
    expect(accuracyByQuarter(h).at(-1)!.jobs).toBe(
      accuracyByQuarter(getSeedHistory()).at(-1)!.jobs + 1,
    );
  });
});
