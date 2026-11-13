import { describe, expect, it } from "vitest";
import {
  COMPONENTS,
  DEFAULT_WEIGHTS,
  componentsFor,
  normalizeWeights,
  priorityHash,
  rankReports,
  scoreReport,
  type PriorityInput,
} from "./priority";
import { PLACES, placesNear } from "./places";
import { PRIORITY_SEED, priorityInputsFor } from "./priority-seed";
import type { DemoMarker } from "./demo-content";

const base: PriorityInput = {
  id: "r",
  category: "pothole",
  status: "reported",
  severity: 3,
  hazardTo: "cars",
  srType: "Pothole in Street Complaint",
  daysOpen: 0,
  typicalDays: 7,
  neighbors: 0,
  signatures: 0,
  stillBrokenVerifications: 0,
  nearPlaces: [],
  onArterial: false,
  weatherAlertActive: false,
};
const r = (o: Partial<PriorityInput>): PriorityInput => ({ ...base, ...o });

describe("components", () => {
  it("danger = severity/5 × hazard multiplier, capped at 1", () => {
    expect(componentsFor(r({ severity: 3, hazardTo: "cars" })).danger).toBeCloseTo(0.6);
    expect(componentsFor(r({ severity: 3, hazardTo: "bikes" })).danger).toBeCloseTo(0.72);
    expect(componentsFor(r({ severity: 3, hazardTo: "pedestrians" })).danger).toBeCloseTo(0.78);
    expect(componentsFor(r({ severity: 5, hazardTo: "pedestrians" })).danger).toBe(1);
    expect(componentsFor(r({ severity: null, hazardTo: null })).danger).toBe(0);
  });

  it("overdue = min(days/typical, 3)/3; unknown typical scores 0", () => {
    expect(componentsFor(r({ daysOpen: 7, typicalDays: 7 })).overdue).toBeCloseTo(1 / 3);
    expect(componentsFor(r({ daysOpen: 70, typicalDays: 7 })).overdue).toBe(1);
    expect(componentsFor(r({ daysOpen: 70, typicalDays: null })).overdue).toBe(0);
  });

  it("community = ln(1 + neighbors + signatures)/ln(21), capped at 1", () => {
    expect(componentsFor(r({ neighbors: 0 })).community).toBe(0);
    expect(componentsFor(r({ neighbors: 8 })).community).toBeCloseTo(Math.log(9) / Math.log(21));
    expect(componentsFor(r({ neighbors: 50 })).community).toBe(1);
  });

  it("trust only for disputed; hazard only for ice/snow during an alert", () => {
    expect(componentsFor(r({ status: "disputed" })).trust).toBe(1);
    expect(componentsFor(r({ status: "city_complete" })).trust).toBe(0);
    expect(componentsFor(r({ category: "ice", weatherAlertActive: true })).hazard).toBe(1);
    expect(componentsFor(r({ category: "ice", weatherAlertActive: false })).hazard).toBe(0);
    expect(componentsFor(r({ category: "pothole", weatherAlertActive: true })).hazard).toBe(0);
  });

  it("place uses the strongest kind within 150 m", () => {
    const harte = PLACES.find((p) => p.id === "bret-harte")!;
    const near = placesNear({ lat: harte.lat + 0.0005, lng: harte.lng });
    expect(near[0]?.id).toBe("bret-harte");
    expect(componentsFor(r({ nearPlaces: near })).place).toBe(1);
    expect(placesNear({ lat: harte.lat + 0.01, lng: harte.lng })).toHaveLength(0);
  });
});

describe("score", () => {
  it("weights normalize to 100", () => {
    const w = normalizeWeights({ danger: 1, trust: 1, overdue: 1, place: 1, community: 0, hazard: 0 });
    expect(COMPONENTS.reduce((s, c) => s + w[c], 0)).toBeCloseTo(100);
    expect(w.danger).toBeCloseTo(25);
  });

  it("a maxed-out report scores 100", () => {
    const harte = PLACES[0]!;
    const res = scoreReport(
      r({
        category: "ice",
        status: "disputed",
        severity: 5,
        hazardTo: "pedestrians",
        daysOpen: 100,
        neighbors: 30,
        nearPlaces: placesNear(harte),
        weatherAlertActive: true,
      }),
    );
    expect(res.score).toBe(100);
  });

  it("hand-computed hero row: disputed pothole, 23 days, 8 neighbors + 6 signatures", () => {
    const res = scoreReport(
      r({ status: "disputed", severity: 4, hazardTo: "bikes", daysOpen: 23, typicalDays: 7.03, neighbors: 8, signatures: 6, stillBrokenVerifications: 3 }),
    );
    // danger 30×0.96=28.8, trust 20, overdue 20×1=20, community 10×ln15/ln21=8.9 → 77.7
    expect(res.points.danger).toBeCloseTo(28.8);
    expect(res.points.trust).toBe(20);
    expect(res.points.overdue).toBe(20);
    expect(res.points.community).toBeCloseTo(8.9);
    expect(res.score).toBe(78);
    expect(res.urgent).toBe(true);
    expect(res.urgentRules).toHaveLength(2);
    expect(res.reasons.map((x) => x.text)).toEqual([
      "Severity 4 of 5, risk to bikes",
      "City said fixed, 3 neighbors say no",
      "Open 23 days (usually 7)",
      "8 neighbors on this, 6 signed",
    ]);
    expect(res.reasons[0]?.source).toBe("ai_photo");
  });

  it("reasons skip zero components and use en-US numbers", () => {
    const res = scoreReport(r({ neighbors: 1200, severity: null, hazardTo: null }));
    expect(res.reasons.map((x) => x.component)).toEqual(["community"]);
    expect(res.reasons[0]?.text).toBe("1,200 neighbors on this");
  });
});

describe("urgent rules", () => {
  it("severity 5 with pedestrians", () => {
    expect(scoreReport(r({ severity: 5, hazardTo: "pedestrians" })).urgent).toBe(true);
    expect(scoreReport(r({ severity: 5, hazardTo: "cars" })).urgent).toBe(false);
  });
  it("≥3 still-broken photos on a City-complete report", () => {
    expect(scoreReport(r({ status: "city_complete", stillBrokenVerifications: 3 })).urgent).toBe(true);
    expect(scoreReport(r({ status: "city_complete", stillBrokenVerifications: 2 })).urgent).toBe(false);
    expect(scoreReport(r({ status: "reported", stillBrokenVerifications: 3 })).urgent).toBe(false);
  });
  it("ice on an arterial during an alert", () => {
    expect(scoreReport(r({ category: "ice", onArterial: true, weatherAlertActive: true })).urgent).toBe(true);
    expect(scoreReport(r({ category: "ice", onArterial: false, weatherAlertActive: true })).urgent).toBe(false);
  });
  it("open more than 2× typical", () => {
    expect(scoreReport(r({ daysOpen: 15, typicalDays: 7 })).urgent).toBe(true);
    expect(scoreReport(r({ daysOpen: 14, typicalDays: 7 })).urgent).toBe(false);
  });
});

describe("ranking", () => {
  it("urgent first, then score", () => {
    const ranked = rankReports([
      r({ id: "high-score", severity: 5, hazardTo: "cars", neighbors: 20 }),
      r({ id: "urgent-low", severity: 1, daysOpen: 30, typicalDays: 7 }),
    ]);
    expect(ranked.map((x) => x.id)).toEqual(["urgent-low", "high-score"]);
  });

  it("re-sorts when weights change, with no other inputs", () => {
    const a = r({ id: "a", severity: 5, hazardTo: "cars" });
    const b = r({ id: "b", severity: 1, neighbors: 20 });
    expect(rankReports([a, b], DEFAULT_WEIGHTS)[0]?.id).toBe("a");
    expect(rankReports([a, b], { ...DEFAULT_WEIGHTS, danger: 0, community: 100 })[0]?.id).toBe("b");
  });

  it("demo: the S Woodlawn disputed pothole is the top urgent item; ice is also urgent", () => {
    const markers: DemoMarker[] = [
      { id: "m1", category: "pothole", status: "disputed", lat: 41.7897, lng: -87.5965, age: "23d", title: "Pothole", address: "S Woodlawn Ave & E 58th St", neighbors: 8 },
      { id: "m6", category: "ice", status: "reported", lat: 41.7951, lng: -87.5853, age: "2h left", title: "Ice", address: "S Lake Park Ave & E 55th St", neighbors: 5, hazard: true },
      { id: "m2", category: "streetlight", status: "crew_assigned", lat: 41.7935, lng: -87.5918, age: "5d", title: "Light", address: "S Dorchester Ave & E 56th St", neighbors: 3 },
      { id: "m5", category: "graffiti", status: "verified_fixed", lat: 41.797, lng: -87.5845, age: "9d", title: "Graffiti", address: "S Cornell Ave & E 54th St", neighbors: 4 },
    ];
    const ranked = rankReports(priorityInputsFor(markers, { weatherAlertActive: true }));
    expect(ranked.map((x) => x.id)).toEqual(["m1", "m6", "m2"]); // verified_fixed left out
    expect(ranked.filter((x) => x.urgent).map((x) => x.id)).toEqual(["m1", "m6"]);
    expect(PRIORITY_SEED["m1"]?.daysOpen).toBe(23);
  });
});

describe("priorityHash", () => {
  it("changes only when priority-relevant fields change", () => {
    expect(priorityHash(r({}))).toBe(priorityHash(r({})));
    expect(priorityHash(r({}))).not.toBe(priorityHash(r({ neighbors: 1 })));
    expect(priorityHash(r({ daysOpen: 3.1 }))).toBe(priorityHash(r({ daysOpen: 3.9 })));
  });
});

describe("reason wording", () => {
  it("uses hours under a day", () => {
    const res = scoreReport(r({ category: "ice", srType: "Ice and Snow Removal Request", daysOpen: 4 / 24, typicalDays: 0.19 }));
    expect(res.reasons.find((x) => x.component === "overdue")?.text).toBe("Open 4 hours (usually same day)");
  });
  it("leaves planned road work out of the ranking", () => {
    const inputs = priorityInputsFor([
      { id: "m8", category: "pothole", kind: "road_work", status: "crew_assigned", lat: 41.79144, lng: -87.59563, age: "2d", title: "Road work", address: "E 57th St", neighbors: 0 },
    ]);
    expect(inputs).toHaveLength(0);
  });
});

describe("live demo data", () => {
  it("matches the SQL view: m1 first, at least 2 urgent, same scores", async () => {
    const { HYDE_PARK_MARKERS } = await import("./demo-content");
    const ranked = rankReports(priorityInputsFor(HYDE_PARK_MARKERS, { weatherAlertActive: true }));
    expect(ranked[0]?.id).toBe("m1");
    expect(ranked.filter((x) => x.urgent).length).toBeGreaterThanOrEqual(2);
    // Scores computed by docs/sql/002_priority.sql against docs/sql/001_reports.sql seeds (PGlite run).
    expect(Object.fromEntries(ranked.map((x) => [x.id, x.score]))).toMatchObject({ m1: 78, m6: 35, m2: 29, m7: 24, m3: 23, m4: 20 });
  });
});

describe("safety score as the danger input (safety-score)", () => {
  it("uses safetyScore × hazard multiplier instead of severity when present", () => {
    const withSafety = scoreReport({ ...base, severity: 2, hazardTo: "bikes", safetyScore: 0.8 });
    // 0.8 × 1.2 = 0.96 → 30 × 0.96 = 28.8 points (severity 2 alone would give 30 × 0.48 = 14.4)
    expect(withSafety.components.danger).toBeCloseTo(0.96, 5);
    expect(withSafety.points.danger).toBe(28.8);
    const danger = withSafety.reasons.find((r) => r.component === "danger")!;
    expect(danger.text).toBe("High safety risk to bikes");
    expect(danger.sourceLabel).toBe("AI safety check");
    expect(danger.ai).toBe(true);
  });

  it("falls back to severity while the report has no safety score", () => {
    const r = scoreReport({ ...base, severity: 4, hazardTo: "pedestrians", safetyScore: null });
    expect(r.components.danger).toBeCloseTo(1, 5); // 0.8 × 1.3 capped at 1
    const danger = r.reasons.find((x) => x.component === "danger")!;
    expect(danger.text).toMatch(/^Severity 4 of 5/);
    expect(danger.sourceLabel).toBe("AI read the photo");
  });

  it("caps danger at 1 and treats a 0 score as no danger", () => {
    expect(scoreReport({ ...base, hazardTo: "pedestrians", safetyScore: 0.95 }).components.danger).toBe(1);
    const zero = scoreReport({ ...base, severity: 5, safetyScore: 0 });
    expect(zero.components.danger).toBe(0);
    expect(zero.reasons.some((x) => x.component === "danger")).toBe(false);
  });

  it("only the danger reason is marked as AI", () => {
    const r = scoreReport({ ...base, status: "disputed", stillBrokenVerifications: 3, neighbors: 8, safetyScore: 0.6 });
    expect(r.reasons.filter((x) => x.ai).map((x) => x.component)).toEqual(["danger"]);
  });

  it("changes the priority hash when the safety score changes (the saved brief is refreshed)", () => {
    expect(priorityHash({ ...base, safetyScore: 0.4 })).not.toBe(priorityHash({ ...base, safetyScore: 0.9 }));
    expect(priorityHash({ ...base, safetyScore: null })).toBe(priorityHash(base));
  });

  it("keeps the hero m1 as the top urgent item even with a modest safety score", async () => {
    const { HYDE_PARK_MARKERS } = await import("./demo-content");
    const markers = HYDE_PARK_MARKERS.map((m) => (m.id === "m1" ? { ...m, safetyScore: 0.55 } : { ...m, safetyScore: 0.9 }));
    const ranked = rankReports(priorityInputsFor(markers, { weatherAlertActive: true }));
    expect(ranked[0]!.id).toBe("m1");
    expect(ranked[0]!.urgent).toBe(true);
  });
});
