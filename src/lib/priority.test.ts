import { describe, expect, it } from "vitest";
import {
  becauseClause,
  chipReason,
  COMPONENTS,
  componentsFor,
  DEFAULT_WEIGHTS,
  isSafetyRisk,
  normalizeWeights,
  priorityHash,
  rankReports,
  REPORTS_CAP,
  scoreReport,
  scoreUrgency,
  URGENT_SCORE,
  type PriorityInput,
  type UrgencyInput,
} from "./priority";
import { PLACES, placesNear } from "./places";
import { priorityInputsFor } from "./priority-seed";
import type { DemoMarker } from "./demo-content";

const u0: UrgencyInput = {
  id: "p",
  severity: null,
  reports: 0,
  daysWaiting: 0,
  places: [],
  bikeLane: false,
  darkCrosswalk: false,
  safetyScore: null,
  signatures: 0,
  disputed: false,
  stillBroken: 0,
};
const u = (o: Partial<UrgencyInput>): UrgencyInput => ({ ...u0, ...o });

describe("weights", () => {
  it("default weights are the spec's and sum to 100", () => {
    expect(DEFAULT_WEIGHTS).toEqual({ severity: 25, reports: 20, waiting: 15, safety: 20, petition: 10, disputed: 10 });
    expect(COMPONENTS.reduce((s, c) => s + DEFAULT_WEIGHTS[c], 0)).toBe(100);
  });

  it("tuned weights are normalized back to 100", () => {
    const w = normalizeWeights({ severity: 50, reports: 50, waiting: 0, safety: 0, petition: 0, disputed: 0 });
    expect(COMPONENTS.reduce((s, c) => s + w[c], 0)).toBeCloseTo(100);
    expect(w.severity).toBeCloseTo(50);
    expect(normalizeWeights({ severity: 0, reports: 0, waiting: 0, safety: 0, petition: 0, disputed: 0 }).severity).toBe(0);
  });
});

describe("components", () => {
  it("severity = severity/5 from the photos", () => {
    expect(componentsFor(u({ severity: 4 })).severity).toBeCloseTo(0.8);
    expect(componentsFor(u({ severity: null })).severity).toBe(0);
  });

  it("reports are log-scaled and capped, so one very active block can't dominate", () => {
    const c = (n: number) => componentsFor(u({ reports: n })).reports;
    expect(c(0)).toBe(0);
    expect(c(5)).toBeCloseTo(Math.log(6) / Math.log(1 + REPORTS_CAP));
    expect(c(REPORTS_CAP)).toBeCloseTo(1);
    expect(c(500)).toBe(1);
    // Log scale: 5 reports already earn more than half the points; 4× the reports earn far less than 4×.
    expect(c(5)).toBeGreaterThan(0.5);
    expect(c(20) / c(5)).toBeLessThan(2);
  });

  it("waiting = days / 60, capped", () => {
    expect(componentsFor(u({ daysWaiting: 30 })).waiting).toBeCloseTo(0.5);
    expect(componentsFor(u({ daysWaiting: 365 })).waiting).toBe(1);
  });

  it("safety = the strongest signal: school 1, dark crosswalk 0.9, bike lane 0.8, or the AI safety score", () => {
    const harte = PLACES.find((p) => p.id === "bret-harte")!;
    const near = placesNear({ lat: harte.lat + 0.0005, lng: harte.lng });
    expect(componentsFor(u({ places: near })).safety).toBe(1);
    expect(componentsFor(u({ darkCrosswalk: true })).safety).toBe(0.9);
    expect(componentsFor(u({ bikeLane: true })).safety).toBe(0.8);
    expect(componentsFor(u({ bikeLane: true, safetyScore: 0.95 })).safety).toBe(0.95);
    expect(componentsFor(u({})).safety).toBe(0);
  });

  it("petition = signatures / 8, capped; disputed is 0 or 1", () => {
    expect(componentsFor(u({ signatures: 4 })).petition).toBeCloseTo(0.5);
    expect(componentsFor(u({ signatures: 30 })).petition).toBe(1);
    expect(componentsFor(u({ disputed: true })).disputed).toBe(1);
  });
});

describe("score", () => {
  it("a maxed-out project scores 100; an empty one 0", () => {
    const max = u({ severity: 5, reports: 99, daysWaiting: 99, darkCrosswalk: true, safetyScore: 1, signatures: 8, disputed: true });
    expect(scoreUrgency(max).score).toBe(100);
    expect(scoreUrgency(u0).score).toBe(0);
  });

  it("hand-computed: severity 4, 25 reports, 23 days, bike lane, 7 signatures, disputed = 81", () => {
    const r = scoreUrgency(u({ severity: 4, reports: 25, daysWaiting: 23, bikeLane: true, signatures: 7, disputed: true }));
    // 20 + 20 + 15×23/60 (5.75) + 16 + 8.75 + 10 = 80.5 → 81
    expect(r.points).toEqual({ severity: 20, reports: 20, waiting: 5.8, safety: 16, petition: 8.8, disputed: 10 });
    expect(r.score).toBe(81);
    expect(r.urgent).toBe(true);
  });

  it(`urgent exactly at ${URGENT_SCORE} or more`, () => {
    // 25 (severity 5) + 10 (disputed) + 10 (petition) + 18 (dark crosswalk) = 63: not urgent.
    // 25 + 10 + 10 + 20 (school zone) + 5 (20 days of 60) = 70: urgent.
    const base = u({ severity: 5, disputed: true, signatures: 8, darkCrosswalk: true });
    expect(scoreUrgency(base).score).toBe(63);
    expect(scoreUrgency(base).urgent).toBe(false);
    const at70 = scoreUrgency(u({ severity: 5, disputed: true, signatures: 8, places: placesNear(PLACES[0]!), reports: 0, daysWaiting: 20 }));
    expect(at70.score).toBe(70);
    expect(at70.urgent).toBe(true);
  });

  it("re-weighting changes the score with no other inputs", () => {
    const x = u({ severity: 5, reports: 1 });
    const a = scoreUrgency(x).score;
    const b = scoreUrgency(x, { ...DEFAULT_WEIGHTS, severity: 50 }).score;
    expect(b).toBeGreaterThan(a);
  });
});

describe("reasons", () => {
  it("skip zero components, biggest first, en-US numbers", () => {
    const r = scoreUrgency(u({ reports: 1_250, daysWaiting: 23 }));
    expect(r.reasons.map((x) => x.component)).toEqual(["reports", "waiting"]);
    expect(r.reasons[0]!.text).toBe("1,250 reports");
    expect(r.reasons[1]!.text).toBe("Waiting 23 days");
  });

  it("chip texts match the console copy", () => {
    const t = (o: Partial<UrgencyInput>) => chipReason(scoreUrgency(u(o)))?.text;
    expect(t({ disputed: true, signatures: 8, bikeLane: true })).toBe("Marked complete but still broken");
    expect(t({ signatures: 8, bikeLane: true })).toBe("Petition · 8 neighbors");
    expect(t({ bikeLane: true, severity: 5 })).toBe("Safety risk");
    expect(t({ daysWaiting: 45, reports: 20 })).toBe("Waiting 45 days");
    expect(t({ reports: 3 })).toBe("3 reports");
  });

  it("only AI-read values carry the AI flag: photo severity, and safety when the AI score is the top signal", () => {
    const r = scoreUrgency(u({ severity: 3, bikeLane: true, reports: 2 }));
    expect(r.reasons.find((x) => x.component === "severity")?.ai).toBe(true);
    expect(r.reasons.find((x) => x.component === "safety")?.ai).toBe(false);
    expect(r.reasons.find((x) => x.component === "reports")?.ai).toBe(false);
    const ai = scoreUrgency(u({ bikeLane: true, safetyScore: 0.9 }));
    expect(ai.reasons.find((x) => x.component === "safety")).toMatchObject({ ai: true, sourceLabel: "AI safety check" });
  });

  it("because-clauses read as plain sentences", () => {
    const r = chipReason(scoreUrgency(u({ disputed: true })))!;
    expect(becauseClause(r)).toBe("the City marked it complete but neighbors say it is still broken");
    const s = chipReason(scoreUrgency(u({ bikeLane: true })))!;
    expect(becauseClause(s)).toBe("it is a safety risk (bike lane)");
  });

  it("safety-risk locations: school zone, bike lane, dark crosswalk or High AI score; a park alone is not", () => {
    const nichols = PLACES.find((p) => p.id === "nichols")!;
    expect(isSafetyRisk(u({ bikeLane: true }))).toBe(true);
    expect(isSafetyRisk(u({ safetyScore: 0.8 }))).toBe(true);
    expect(isSafetyRisk(u({ places: placesNear(nichols) }))).toBe(false);
  });
});

describe("single reports", () => {
  const base: PriorityInput = {
    id: "r",
    category: "pothole",
    status: "reported",
    severity: 3,
    hazardTo: "cars",
    srType: "Pothole in Street Complaint",
    daysOpen: 0,
    typicalDays: 7,
    neighbors: 1,
    signatures: 0,
    stillBrokenVerifications: 0,
    nearPlaces: [],
    onArterial: false,
    weatherAlertActive: false,
  };

  it("bike lane from hazard_to bikes; dark crosswalk from a light out where people walk", () => {
    expect(scoreReport({ ...base, hazardTo: "bikes" }).components.safety).toBe(0.8);
    expect(scoreReport({ ...base, category: "streetlight", hazardTo: "pedestrians" }).components.safety).toBe(0.9);
  });

  it("demo data: the S Woodlawn disputed pothole (m1) is the top report and urgent", async () => {
    const { HYDE_PARK_MARKERS } = await import("./demo-content");
    const ranked = rankReports(priorityInputsFor(HYDE_PARK_MARKERS));
    expect(ranked[0]?.id).toBe("m1");
    expect(ranked[0]?.urgent).toBe(true);
    expect(ranked[0]?.urgentRules).toEqual([`Score ${URGENT_SCORE} or more`]);
    // Same scores as the SQL view docs/sql/011_urgency.sql over the 001 seeds (PGlite run, 2026-11-13).
    expect(Object.fromEntries(ranked.map((x) => [x.id, x.score]))).toMatchObject({ m1: 75, m2: 38, m6: 27, m3: 22, m4: 17, m7: 15 });
  });

  it("leaves planned road work and verified fixes out", () => {
    const m = (o: Partial<DemoMarker>): DemoMarker => ({ id: "x", category: "pothole", status: "reported", lat: 41.79, lng: -87.6, age: "1d", title: "t", address: "a", neighbors: 0, ...o });
    expect(priorityInputsFor([m({ kind: "road_work", status: "crew_assigned" }), m({ id: "y", status: "verified_fixed" })])).toHaveLength(0);
  });

  it("priorityHash changes only when priority-relevant fields change", () => {
    expect(priorityHash(base)).toBe(priorityHash({ ...base }));
    expect(priorityHash(base)).not.toBe(priorityHash({ ...base, neighbors: 2 }));
    expect(priorityHash(base)).not.toBe(priorityHash({ ...base, safetyScore: 0.5 }));
  });
});
