import { describe, expect, it, vi } from "vitest";

// The server function module pulls in TanStack Start; the mapping helpers don't need it.
vi.mock("@/server-fns/analyze-photo.functions", () => ({ analyzePhoto: vi.fn() }));

import { findDuplicate, intakeToCategory } from "./live-intake";
import type { IntakeResult } from "@/lib/ai/intake";
import type { Report } from "@/lib/reports-store";
import { HYDE_PARK_MARKERS } from "@/lib/demo-content";

const result: IntakeResult = {
  category: "pothole",
  sr_type: "Pothole in Street Complaint",
  department: "CDOT",
  severity: 5,
  severity_reason: "Deep hole in the bike lane",
  hazard_to: "bikes",
  size: { width_in: 24, depth_in: 4 },
  reasons: { category: "Dark depression, broken edges", size: "Compared to the curb" },
  title: "Pothole in curb lane",
  crew_note: "",
  confidence: 0.9,
  is_city_issue: true,
};

const asReports = (): Report[] =>
  HYDE_PARK_MARKERS.map((m) => ({ ...m, createdAt: 0, source: "demo", plusOnes: 0, isDemo: true, mine: false, joined: false }));

describe("intakeToCategory", () => {
  it("maps the model answer into the six editable fields with reasons", () => {
    const c = intakeToCategory(result, "Your location");
    expect(c.fields.map((f) => f.label)).toEqual(["Problem", "City request type", "Department", "Size", "Urgency", "Location"]);
    expect(c.fields[0]).toMatchObject({ value: "Pothole", reason: "Dark depression, broken edges" });
    expect(c.fields[3]).toMatchObject({ value: "~2 ft wide, ~4 in deep", reason: "Compared to the curb" });
    expect(c.fields[4]).toMatchObject({ value: "High", reason: "Deep hole in the bike lane" });
    expect(c.fields[5]!.value).toBe("Your location");
  });
  it("marks ice as a hazard and handles missing size", () => {
    const c = intakeToCategory({ ...result, category: "ice", size: { width_in: null, depth_in: null }, reasons: { category: "Glossy ice", size: null } }, "x");
    expect(c.hazard).toBe(true);
    expect(c.fields[3]!.value).toBe("Not visible in the photo");
  });
});

describe("findDuplicate", () => {
  it("joins the hero for a pothole near Harper Center", () => {
    expect(findDuplicate("pothole", { lat: 41.7889, lng: -87.5955 }, asReports())?.id).toBe("m1");
  });
  it("finds a same-category report within 50 m", () => {
    expect(findDuplicate("streetlight", { lat: 41.79335, lng: -87.59166 }, asReports())?.id).toBe("m2");
  });
  it("returns null when nothing is close", () => {
    expect(findDuplicate("graffiti", { lat: 41.7889, lng: -87.5955 }, asReports())).toBeNull();
  });
});
