import { describe, expect, it } from "vitest";
import type { CompletedRepair } from "./repair-history";
import {
  aiInputFor,
  byType,
  chicagoTodayIso,
  cityReportStats,
  fmtDays,
  fmtPct,
  fmtUsd,
  fmtUsdCompact,
  kpis,
  monthly,
  repeatLocations,
  statsHash,
} from "./city-report";
import { CityReportAiInputSchema, CityReportOutputSchema, demoSummary } from "./ai/city-report";

let n = 0;
function repair(p: Partial<CompletedRepair> & Pick<CompletedRepair, "completedOn">): CompletedRepair {
  n += 1;
  return {
    id: `r${n}`,
    type: "road",
    location: "S Woodlawn Ave, E 57th–58th St",
    areaId: "a-woodlawn",
    lat: 41.79,
    lng: -87.596,
    crew: "Crew 1",
    size: 10,
    sizeUnit: "sq yd",
    quantities: {},
    reportedOn: p.completedOn,
    startedOn: p.completedOn,
    predictedCost: 1000,
    actualCost: 1000,
    predictedDays: 2,
    actualDays: 2,
    verifiedByResidents: false,
    origin: "seed",
    ...p,
  };
}

const H: CompletedRepair[] = [
  // 2025
  repair({ completedOn: "2025-03-10", actualCost: 4000, actualDays: 4, type: "road" }),
  repair({ completedOn: "2025-09-01", actualCost: 2000, actualDays: 6, type: "sidewalks", areaId: "a-ellis", location: "S Ellis Ave" }),
  // 2026
  repair({ completedOn: "2026-01-15", actualCost: 3000, actualDays: 3, type: "road", reportedOn: "2026-01-01", verifiedByResidents: true, verifiedOn: "2026-01-21" }),
  repair({ completedOn: "2026-01-30", actualCost: 1000, actualDays: 1, type: "streetlights", areaId: "a-ellis", location: "S Ellis Ave" }),
  repair({ completedOn: "2026-06-02", actualCost: 6000, actualDays: 5, type: "road", reportedOn: "2026-05-01", verifiedByResidents: true, verifiedOn: "2026-06-10" }),
  repair({ completedOn: "2026-11-01", actualCost: 500, actualDays: 1, type: "trees", areaId: "a-57th", location: "E 57th St" }),
];

describe("kpis", () => {
  it("is null-safe on an empty year", () => {
    expect(kpis([])).toEqual({ repairs: 0, totalSpent: 0, avgDaysOnSite: null, avgDaysToVerified: null, verifiedShare: null });
  });

  it("sums cost, averages days on site and report-to-verified, and shares verified", () => {
    const k = kpis(H.filter((r) => r.completedOn.startsWith("2026")));
    expect(k.repairs).toBe(4);
    expect(k.totalSpent).toBe(10_500);
    expect(k.avgDaysOnSite).toBe(2.5);
    // (20 + 40) / 2 — only verified repairs count
    expect(k.avgDaysToVerified).toBe(30);
    expect(k.verifiedShare).toBe(0.5);
  });
});

describe("monthly / byType", () => {
  it("puts spend in the month of completion, all 12 months present", () => {
    const m = monthly(H.filter((r) => r.completedOn.startsWith("2026")));
    expect(m).toHaveLength(12);
    expect(m[0]).toMatchObject({ label: "Jan", spent: 4000, repairs: 2 });
    expect(m[5]).toMatchObject({ label: "Jun", spent: 6000, repairs: 1 });
    expect(m[2]!.spent).toBe(0);
  });

  it("orders types by spend and keeps empty types with null days", () => {
    const t = byType(H.filter((r) => r.completedOn.startsWith("2026")));
    expect(t.map((x) => x.type)).toEqual(["road", "streetlights", "trees", "sidewalks"]);
    expect(t[0]).toMatchObject({ spent: 9000, repairs: 2, avgDaysOnSite: 4 });
    expect(t[3]).toMatchObject({ repairs: 0, avgDaysOnSite: null });
  });
});

describe("repeat locations", () => {
  it("counts 3+ repairs over the selected and previous year, only if repaired this year", () => {
    const rows = repeatLocations(H, 2026);
    expect(rows.map((r) => r.areaId)).toEqual(["a-woodlawn"]);
    expect(rows[0]).toMatchObject({ repairs: 3, spent: 13_000, firstOn: "2025-03-10", lastOn: "2026-06-02", types: ["road"] });
    // 2027 would only see 2026 + 2027 → Woodlawn has 2 in-window repairs and none in 2027.
    expect(repeatLocations(H, 2027)).toEqual([]);
  });
});

describe("cityReportStats", () => {
  it("ranks areas by repairs then spend and compares with the previous year", () => {
    const s = cityReportStats(H, 2026);
    expect(s.throughDate).toBe("2026-11-01");
    expect(s.topAreas.map((a) => [a.areaId, a.repairs])).toEqual([
      ["a-woodlawn", 2],
      ["a-ellis", 1],
      ["a-57th", 1],
    ]);
    expect(s.previous?.totalSpent).toBe(6000);
  });

  it("has no previous year for the first year of history", () => {
    const s = cityReportStats(H, 2025);
    expect(s.previous).toBeNull();
    expect(s.repeatLocations).toEqual([]);
  });

  it("cuts the running year off at `through`, so the label and totals agree", () => {
    const h = [
      repair({ completedOn: "2026-11-12", actualCost: 100 }),
      repair({ completedOn: "2026-11-13", actualCost: 200, origin: "demo" }),
      repair({ completedOn: "2026-11-14", actualCost: 400 }),
    ];
    const s = cityReportStats(h, 2026, "2026-11-13");
    expect(s.throughDate).toBe("2026-11-13");
    expect(s.kpis.repairs).toBe(2);
    expect(s.kpis.totalSpent).toBe(300);
    expect(s.monthly.reduce((t, m) => t + m.spent, 0)).toBe(300);
    expect(s.byType.reduce((t, x) => t + x.spent, 0)).toBe(300);
    expect(s.areas.reduce((t, a) => t + a.spent, 0)).toBe(300);
    expect(s.demoRepairs).toBe(1);
  });

  it("reads today on the Chicago calendar", () => {
    // 03:30 UTC on Nov 14 is still Nov 13 in Chicago (UTC-6).
    expect(chicagoTodayIso(new Date("2026-11-14T03:30:00Z"))).toBe("2026-11-13");
    expect(chicagoTodayIso(new Date("2026-11-14T06:30:00Z"))).toBe("2026-11-14");
  });

  it("renders an empty year without throwing", () => {
    const s = cityReportStats([], 2024);
    expect(s.kpis.repairs).toBe(0);
    expect(s.topAreas).toEqual([]);
    expect(s.throughDate).toBeNull();
  });
});

describe("AI input", () => {
  it("contains aggregates only (no record ids, crews or coordinates) and hashes stably", () => {
    const s = cityReportStats(H, 2026);
    const input = aiInputFor(s, H, true);
    const json = JSON.stringify(input);
    expect(json).not.toMatch(/"r\d+"|Crew|41\.79|-87\./);
    expect(input.totals).toEqual({ repairs: 4, spent_usd: 10_500, avg_days_on_site: 2.5, avg_days_report_to_verified: 30, verified_by_residents_pct: 50 });
    expect(input.by_type.find((t) => t.type === "Road")).toMatchObject({ avg_days_on_site: 4, prev_avg_days_on_site: 4 });
    expect(statsHash(input)).toBe(statsHash(aiInputFor(cityReportStats(H, 2026), H, true)));
    expect(statsHash(input)).not.toBe(statsHash(aiInputFor(cityReportStats(H, 2025), H, false)));
  });
});

describe("demo summary + schemas", () => {
  it("builds a schema-valid demo summary from the aggregates, also for an empty year", () => {
    for (const [year, ytd] of [[2025, false], [2026, true], [2024, false]] as const) {
      const input = aiInputFor(cityReportStats(H, year), H, ytd);
      expect(CityReportAiInputSchema.safeParse(input).success).toBe(true);
      const s = demoSummary(input);
      expect(CityReportOutputSchema.safeParse(s).success).toBe(true);
      expect(s.recommendations).toHaveLength(3);
    }
    const s26 = demoSummary(aiInputFor(cityReportStats(H, 2026), H, true));
    expect(s26.overview).toMatch(/^So far in 2026, the City spent \$11K on 4 completed repairs/);
    expect(s26.overview).toContain("S Woodlawn Ave, E 57th–58th St with 3 repairs");
  });

  it("rejects ward language and the wrong number of recommendations", () => {
    const ok = { overview: "x".repeat(80), recommendations: ["Fix the block for good.", "Bundle jobs by area.", "Ask residents to verify."] };
    expect(CityReportOutputSchema.safeParse(ok).success).toBe(true);
    expect(CityReportOutputSchema.safeParse({ ...ok, recommendations: ok.recommendations.slice(0, 2) }).success).toBe(false);
    expect(CityReportOutputSchema.safeParse({ ...ok, overview: `The ward office spent ${"x".repeat(80)}` }).success).toBe(false);
  });
});

describe("format (en-US)", () => {
  it("formats money, days and shares", () => {
    expect(fmtUsd(1234567.4)).toBe("$1,234,567");
    expect(fmtUsdCompact(412_000)).toBe("$412K");
    expect(fmtDays(2.25)).toBe("2.3 days");
    expect(fmtDays(null)).toBe("–");
    expect(fmtPct(0.456)).toBe("46%");
  });
});
