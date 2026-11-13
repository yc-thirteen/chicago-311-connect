/**
 * Government Console data: demo blocks, unit costs, and the estimate math (SPEC §7.3–7.5).
 * The AI picks the treatment and quantities; prices always come from UNIT_COSTS, never the model.
 * Everything here is Simulated / Assumption until the 311 import and unit_costs table exist.
 */
import type { Category } from "./demo-content";

export type UnitKey = "overlay" | "markings" | "ada" | "patch" | "light" | "removal" | "planting" | "sidewalk";
/**
 * Unit prices (Prototype assumption). Streetlights, trees and sidewalks match the all-in unit costs
 * of the Simulated repair history (src/lib/repair-history-seed.ts): ≈ $3,600 per light, ≈ $1,300
 * per tree job (removal $1,500, replacement planting $1,100), ≈ $18 per sq ft of sidewalk.
 */
export const UNIT_COSTS: Record<UnitKey, { label: string; unit: string; cost: number }> = {
  overlay: { label: "Mill 2 in. and overlay", unit: "sq yd", cost: 42 },
  markings: { label: "Pavement markings", unit: "block", cost: 3_500 },
  ada: { label: "ADA ramp", unit: "ramp", cost: 6_000 },
  patch: { label: "Pothole patch", unit: "block", cost: 2_100 },
  light: { label: "Replace streetlight (LED head + wiring)", unit: "light", cost: 3_600 },
  removal: { label: "Remove damaged parkway tree", unit: "tree", cost: 1_500 },
  planting: { label: "Plant replacement tree", unit: "tree", cost: 1_100 },
  sidewalk: { label: "Replace sidewalk squares", unit: "sq ft", cost: 18 },
};
export const UNIT_COST_SOURCE = "Prototype assumption";
export const CONTINGENCY = 0.1;

export type Treatment = "resurface" | "patch" | "ramps" | "lights" | "trees" | "sidewalk";
/**
 * Treatments the draft-work-order AI step can draft (street and curb-ramp work). Streetlight, tree
 * and sidewalk projects use the code estimate (quantities × unit costs) with no AI draft.
 */
export const AI_DRAFT_TREATMENTS: Treatment[] = ["resurface", "patch", "ramps"];
/** The unit list the AI drafts from (street work only; it never sees prices). */
export const AI_UNIT_KEYS: UnitKey[] = ["overlay", "markings", "ada", "patch"];
/**
 * Calibration (SPEC §7.5): factor = median(actual / estimate) over the last 20 finished jobs of
 * this treatment; range = the interquartile range of the same ratios. From simulated job history.
 */
export const CALIBRATION: Record<Treatment, { factor: number; low: number; high: number; jobs: number }> = {
  resurface: { factor: 1.02, low: 0.93, high: 1.085, jobs: 20 },
  patch: { factor: 1.1, low: 0.85, high: 1.3, jobs: 20 },
  ramps: { factor: 1.0, low: 0.95, high: 1.07, jobs: 14 },
  lights: { factor: 1.0, low: 0.88, high: 1.15, jobs: 20 },
  trees: { factor: 0.98, low: 0.85, high: 1.15, jobs: 20 },
  sidewalk: { factor: 1.03, low: 0.92, high: 1.12, jobs: 20 },
};

export type Block = {
  id: string;
  name: string;
  /** Short label with cross streets for the console popover, e.g. "S Woodlawn Ave, 58th–59th". */
  label?: string;
  /** Oldest open report on the block, in days (avgDaysWaiting is the average). */
  oldestDays?: number;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  reports: Partial<Record<Category, number>>;
  residentPhotos: number;
  cityReports: number;
  avgDaysWaiting: number;
  residents: number;
  /** Demo markers inside this block; links the console to resident reports. */
  markerIds: string[];
  /**
   * Urgency inputs for the block as a whole (Simulated): the worst severity analyze-photo read from
   * the block's resident photos (1–5), safety facts from map data, neighbor petition signatures and
   * whether the City marked part of it complete while neighbors say it is still broken. Live
   * reports on the block add to these (src/lib/priority-queue.ts).
   */
  photoSeverity?: number;
  bikeLane?: boolean;
  darkCrosswalk?: boolean;
  petitionSignatures?: number;
  disputed?: boolean;
  draft: {
    treatment: Treatment;
    treatmentLabel: string;
    quantities: Partial<Record<UnitKey, number>>;
    rationale: string[];
    alternative: { label: string; cost: number; note: string };
    daysOnSite: number;
    window: string;
    month: string;
  };
};

export const BLOCKS: Block[] = [
  {
    id: "b-woodlawn-5800",
    label: "S Woodlawn Ave, 58th–59th",
    oldestDays: 23,
    name: "S Woodlawn Ave, 5800 block",
    bbox: [-87.5972, 41.7877, -87.5956, 41.7898],
    reports: { pothole: 17, sidewalk: 5, streetlight: 3 },
    residentPhotos: 6,
    cityReports: 19,
    avgDaysWaiting: 14,
    residents: 410,
    markerIds: ["m1"],
    photoSeverity: 4,
    bikeLane: true,
    draft: {
      treatment: "resurface",
      treatmentLabel: "Resurface the block",
      quantities: { overlay: 2_000, markings: 1, ada: 2 },
      rationale: ["Marked done, 8 neighbors say still broken", "Patched 4 times since 2024", "Curb lane is a bike route"],
      alternative: { label: "Patch only", cost: 2_100, note: "Already failed once this fall" },
      daysOnSite: 3,
      window: "Apr–Oct",
      month: "May 2027",
    },
  },
  {
    id: "b-ellis-5500",
    label: "S Ellis Ave, 55th–56th",
    oldestDays: 52,
    name: "S Ellis Ave, 5500 block",
    bbox: [-87.6021, 41.7932, -87.6005, 41.7953],
    reports: { pothole: 9, sidewalk: 2 },
    residentPhotos: 4,
    cityReports: 7,
    avgDaysWaiting: 31,
    residents: 280,
    markerIds: ["m3"],
    photoSeverity: 4,
    draft: {
      treatment: "resurface",
      treatmentLabel: "Resurface the block",
      quantities: { overlay: 1_600, markings: 1 },
      rationale: ["9 pothole reports in 120 days", "Base layer visible in photos", "Patched twice since 2025"],
      alternative: { label: "Patch only", cost: 2_100, note: "Likely to fail within a season" },
      daysOnSite: 3,
      window: "Apr–Oct",
      month: "Jun 2027",
    },
  },
  {
    id: "b-dorchester-5600",
    label: "S Dorchester Ave, 56th–57th",
    oldestDays: 21,
    name: "S Dorchester Ave, 5600 block",
    bbox: [-87.5924, 41.7914, -87.5908, 41.7934],
    reports: { streetlight: 4, pothole: 2 },
    residentPhotos: 3,
    cityReports: 4,
    avgDaysWaiting: 12,
    residents: 230,
    markerIds: ["m2"],
    photoSeverity: 2,
    darkCrosswalk: true,
    draft: {
      treatment: "patch",
      treatmentLabel: "Patch and restripe",
      quantities: { patch: 1, markings: 1 },
      rationale: ["Only 2 potholes, shallow", "Streetlight already has a crew", "Pavement otherwise sound"],
      alternative: { label: "Resurface", cost: 89_000, note: "Not needed yet" },
      daysOnSite: 1,
      window: "Any month",
      month: "Apr 2027",
    },
  },
  {
    id: "b-53rd-1500",
    label: "E 53rd St, Harper–Lake Park",
    oldestDays: 11,
    name: "E 53rd St, 1500 block",
    bbox: [-87.5895, 41.799, -87.5868, 41.8001],
    reports: { trash: 3, graffiti: 1 },
    residentPhotos: 2,
    cityReports: 3,
    avgDaysWaiting: 6,
    residents: 520,
    markerIds: ["m4"],
    photoSeverity: 2,
    draft: {
      treatment: "patch",
      treatmentLabel: "Patch only",
      quantities: { patch: 1 },
      rationale: ["Reports are trash, not pavement", "One small pothole", "Sanitation handles the alley"],
      alternative: { label: "Resurface", cost: 140_000, note: "Not supported by reports" },
      daysOnSite: 1,
      window: "Any month",
      month: "Apr 2027",
    },
  },
  {
    id: "b-university-5900",
    label: "S University Ave, 59th–60th",
    oldestDays: 17,
    name: "S University Ave, 5900 block",
    bbox: [-87.5988, 41.7859, -87.5972, 41.7879],
    reports: { rodents: 2, sidewalk: 3 },
    residentPhotos: 1,
    cityReports: 4,
    avgDaysWaiting: 9,
    residents: 190,
    markerIds: ["m7"],
    photoSeverity: 3,
    draft: {
      treatment: "ramps",
      treatmentLabel: "Replace 2 corner ramps",
      quantities: { ada: 2 },
      rationale: ["3 sidewalk reports at the corners", "Ramps are not ADA compliant", "Near Midway crossing"],
      alternative: { label: "Patch only", cost: 2_100, note: "Doesn't fix the ramps" },
      daysOnSite: 2,
      window: "Apr–Nov",
      month: "Jul 2027",
    },
  },
  {
    id: "b-lakepark-5500",
    label: "S Lake Park Ave, 55th–56th",
    oldestDays: 6,
    name: "S Lake Park Ave, 5500 block",
    bbox: [-87.5888, 41.7933, -87.5866, 41.7953],
    reports: { ice: 5, pothole: 2 },
    residentPhotos: 2,
    cityReports: 3,
    avgDaysWaiting: 4,
    residents: 640,
    markerIds: ["m6"],
    photoSeverity: 3,
    draft: {
      treatment: "patch",
      treatmentLabel: "Patch only",
      quantities: { patch: 1 },
      rationale: ["Most reports are winter ice", "Ice is a Sanitation hazard, not paving", "2 shallow potholes"],
      alternative: { label: "Resurface", cost: 120_000, note: "Not supported by reports" },
      daysOnSite: 1,
      window: "Any month",
      month: "Apr 2027",
    },
  },
  // Larger corridor blocks without a seeded marker (Simulated), so the console has bigger
  // repairs to rank and plan alongside the seeded ones.
  {
    id: "b-55th-ellis-woodlawn",
    name: "E 55th St, Ellis to Woodlawn",
    label: "E 55th St, Ellis–Woodlawn",
    oldestDays: 41,
    bbox: [-87.6004, 41.7949, -87.5966, 41.7955],
    reports: { pothole: 8, sidewalk: 3 },
    residentPhotos: 3,
    cityReports: 8,
    avgDaysWaiting: 18,
    residents: 900,
    markerIds: [],
    photoSeverity: 3,
    bikeLane: true,
    draft: {
      treatment: "resurface",
      treatmentLabel: "Resurface 2 blocks",
      quantities: { overlay: 4_800, markings: 2, ada: 4 },
      rationale: ["8 pothole reports in 120 days", "Bus route, heavy wear", "4 corners lack ADA ramps"],
      alternative: { label: "Patch only", cost: 6_300, note: "Buys one season" },
      daysOnSite: 5,
      window: "Apr–Oct",
      month: "Jun 2027",
    },
  },
  {
    id: "b-kimbark-5400",
    name: "S Kimbark Ave, 5400 block",
    label: "S Kimbark Ave, 54th–55th",
    oldestDays: 30,
    bbox: [-87.5955, 41.7953, -87.5941, 41.7981],
    reports: { pothole: 7, streetlight: 1 },
    residentPhotos: 2,
    cityReports: 6,
    avgDaysWaiting: 16,
    residents: 260,
    markerIds: [],
    photoSeverity: 4,
    draft: {
      treatment: "resurface",
      treatmentLabel: "Resurface the block",
      quantities: { overlay: 2_400, markings: 1, ada: 2 },
      rationale: ["7 pothole reports in 120 days", "Alligator cracking across both lanes", "Patched 3 times since 2024"],
      alternative: { label: "Patch only", cost: 2_100, note: "Likely to fail within a season" },
      daysOnSite: 3,
      window: "Apr–Oct",
      month: "Jul 2027",
    },
  },
  {
    id: "b-53rd-kimbark-dorchester",
    name: "E 53rd St, Kimbark to Dorchester",
    label: "E 53rd St, Kimbark–Dorchester",
    oldestDays: 35,
    bbox: [-87.5947, 41.7992, -87.5917, 41.7999],
    reports: { pothole: 6, sidewalk: 4, streetlight: 2 },
    residentPhotos: 3,
    cityReports: 9,
    avgDaysWaiting: 12,
    residents: 1_150,
    markerIds: [],
    photoSeverity: 3,
    petitionSignatures: 8,
    draft: {
      treatment: "resurface",
      treatmentLabel: "Resurface 2 blocks of 53rd St",
      quantities: { overlay: 6_000, markings: 3, ada: 6 },
      rationale: ["Busiest retail street in the area", "12 reports across 2 blocks", "6 corners need ADA ramps"],
      alternative: { label: "Patch only", cost: 6_300, note: "Buys one season" },
      daysOnSite: 6,
      window: "Apr–Oct",
      month: "Aug 2027",
    },
  },
  {
    id: "b-blackstone-5600",
    name: "S Blackstone Ave, 5600 block",
    label: "S Blackstone Ave, 56th–57th",
    oldestDays: 19,
    bbox: [-87.5906, 41.7916, -87.5898, 41.7931],
    reports: { pothole: 5, tree: 1 },
    residentPhotos: 1,
    cityReports: 5,
    avgDaysWaiting: 10,
    residents: 310,
    markerIds: [],
    photoSeverity: 3,
    draft: {
      treatment: "resurface",
      treatmentLabel: "Resurface the block",
      quantities: { overlay: 2_200, markings: 1, ada: 2 },
      rationale: ["5 pothole reports in 120 days", "Base failing near the alley", "School walking route"],
      alternative: { label: "Patch only", cost: 2_100, note: "Likely to fail within a season" },
      daysOnSite: 3,
      window: "Apr–Oct",
      month: "Sep 2027",
    },
  },
  {
    id: "b-59th-ellis-university",
    name: "E 59th St, Ellis to University",
    label: "E 59th St, Ellis–University",
    oldestDays: 28,
    bbox: [-87.6012, 41.78795, -87.5983, 41.7884],
    reports: { pothole: 6, sidewalk: 3 },
    residentPhotos: 2,
    cityReports: 7,
    avgDaysWaiting: 15,
    residents: 380,
    markerIds: [],
    photoSeverity: 3,
    bikeLane: true,
    draft: {
      treatment: "resurface",
      treatmentLabel: "Resurface along the Midway",
      quantities: { overlay: 5_000, markings: 2, ada: 4 },
      rationale: ["Heavy bike and walking traffic", "9 reports along the Midway", "Ponding after every rain"],
      alternative: { label: "Patch only", cost: 4_200, note: "Doesn't fix the ponding" },
      daysOnSite: 5,
      window: "Apr–Oct",
      month: "Oct 2027",
    },
  },
  {
    id: "b-stony-5600",
    name: "S Stony Island Ave, 56th to 59th",
    label: "S Stony Island Ave, 56th–59th",
    oldestDays: 44,
    bbox: [-87.5872, 41.788, -87.5858, 41.7931],
    reports: { pothole: 11, sidewalk: 2, streetlight: 2 },
    residentPhotos: 2,
    cityReports: 13,
    avgDaysWaiting: 20,
    residents: 700,
    markerIds: [],
    photoSeverity: 4,
    darkCrosswalk: true,
    disputed: true,
    draft: {
      treatment: "resurface",
      treatmentLabel: "Resurface 3 blocks of Stony Island",
      quantities: { overlay: 9_000, markings: 4, ada: 8 },
      rationale: ["Arterial with 15 reports", "Ruts in both curb lanes", "8 corners need ADA ramps"],
      alternative: { label: "Patch only", cost: 8_400, note: "Buys one season" },
      daysOnSite: 8,
      window: "Apr–Oct",
      month: "Aug 2027",
    },
  },
  // Streetlight, tree and sidewalk projects (Simulated), so every repair type is in the queue.
  // Coordinates on real Hyde Park streets; no seeded marker. No AI draft: the work order shows
  // the code estimate (quantities × unit costs) and the AI prediction from similar past repairs.
  {
    id: "b-60th-ellis-woodlawn",
    name: "E 60th St, Ellis to Woodlawn",
    label: "E 60th St, Ellis–Woodlawn",
    oldestDays: 33,
    bbox: [-87.6012, 41.7858, -87.5964, 41.7861],
    reports: { streetlight: 7 },
    residentPhotos: 3,
    cityReports: 5,
    avgDaysWaiting: 19,
    residents: 450,
    markerIds: [],
    photoSeverity: 3,
    darkCrosswalk: true,
    draft: {
      treatment: "lights",
      treatmentLabel: "Replace 7 streetlights on the Midway",
      quantities: { light: 7 },
      rationale: ["7 lights out along the Midway's south edge", "Same circuit, so one crew visit", "Crosswalks at Ellis and University are dark"],
      alternative: { label: "Replace bulbs only", cost: 4_200, note: "Wiring fault would return" },
      daysOnSite: 2,
      window: "Any month",
      month: "Jan 2027",
    },
  },
  {
    id: "b-harper-5600",
    name: "S Harper Ave, 5600 block",
    label: "S Harper Ave, 56th–57th",
    oldestDays: 12,
    bbox: [-87.5895, 41.7915, -87.5885, 41.7933],
    reports: { streetlight: 4 },
    residentPhotos: 2,
    cityReports: 3,
    avgDaysWaiting: 8,
    residents: 340,
    markerIds: [],
    photoSeverity: 2,
    draft: {
      treatment: "lights",
      treatmentLabel: "Replace 4 streetlights",
      quantities: { light: 4 },
      rationale: ["4 lights out on the walk to the Metra", "Poles are sound, only the heads failed", "Station entrance is dark at night"],
      alternative: { label: "Replace bulbs only", cost: 2_400, note: "Old heads fail again soon" },
      daysOnSite: 1,
      window: "Any month",
      month: "Feb 2027",
    },
  },
  {
    id: "b-dorchester-5400",
    name: "S Dorchester Ave, 5400 block",
    label: "S Dorchester Ave, 54th–55th",
    oldestDays: 27,
    bbox: [-87.59225, 41.7957, -87.59125, 41.7979],
    reports: { tree: 5, sidewalk: 1 },
    residentPhotos: 3,
    cityReports: 4,
    avgDaysWaiting: 16,
    residents: 260,
    markerIds: [],
    photoSeverity: 3,
    draft: {
      treatment: "trees",
      treatmentLabel: "Remove 3 storm-damaged trees, replant 3",
      quantities: { removal: 3, planting: 3 },
      rationale: ["October storm split 3 parkway elms", "Hanging limbs over the sidewalk", "On the walk to Murray school"],
      alternative: { label: "Prune only", cost: 2_400, note: "Split trunks can't be saved" },
      daysOnSite: 2,
      window: "Nov–Apr",
      month: "Mar 2027",
    },
  },
  {
    id: "b-blackstone-5400",
    name: "S Blackstone Ave, 5400 block",
    label: "S Blackstone Ave, 54th–55th",
    oldestDays: 45,
    bbox: [-87.5909, 41.7957, -87.5899, 41.7979],
    reports: { tree: 3 },
    residentPhotos: 1,
    cityReports: 3,
    avgDaysWaiting: 30,
    residents: 220,
    markerIds: [],
    photoSeverity: 2,
    draft: {
      treatment: "trees",
      treatmentLabel: "Remove 4 dead ash trees, replant 4",
      quantities: { removal: 4, planting: 4 },
      rationale: ["4 ash trees dead from emerald ash borer", "No limbs down yet", "Replant with mixed species"],
      alternative: { label: "Remove only", cost: 6_600, note: "Leaves the parkway bare" },
      daysOnSite: 2,
      window: "Nov–Apr",
      month: "Apr 2027",
    },
  },
  {
    id: "b-kimbark-5600",
    name: "S Kimbark Ave, 5600 block",
    label: "S Kimbark Ave, 56th–57th",
    oldestDays: 34,
    bbox: [-87.5954, 41.7916, -87.5942, 41.7932],
    reports: { sidewalk: 5, tree: 1 },
    residentPhotos: 3,
    cityReports: 4,
    avgDaysWaiting: 21,
    residents: 300,
    markerIds: [],
    photoSeverity: 3,
    draft: {
      treatment: "sidewalk",
      treatmentLabel: "Replace heaved sidewalk and 2 ramps",
      quantities: { sidewalk: 1_200, ada: 2 },
      rationale: ["Heaved squares by Ray school's entrance", "Tree roots lifted 2 in. lips", "Corner ramps are not ADA compliant"],
      alternative: { label: "Grind the lips only", cost: 3_500, note: "Roots keep lifting the squares" },
      daysOnSite: 3,
      window: "Apr–Nov",
      month: "May 2027",
    },
  },
];

export function totalReports(b: Block) {
  return Object.values(b.reports).reduce((s, n) => s + (n ?? 0), 0);
}

export type Estimate = {
  lines: { key: UnitKey; label: string; unit: string; qty: number; unitCost: number; total: number }[];
  subtotal: number;
  contingency: number;
  total: number;
  low: number;
  high: number;
};

export const UNIT_KEYS = Object.keys(UNIT_COSTS) as UnitKey[];
export const TREATMENTS: Treatment[] = ["resurface", "patch", "ramps", "lights", "trees", "sidewalk"];
/** Who does the work, by treatment (shown on the work order). */
export const CREW: Record<Treatment, string> = {
  resurface: "CDOT paving crew",
  patch: "CDOT pothole crew",
  ramps: "CDOT concrete crew",
  lights: "CDOT electrical crew",
  trees: "Streets & San forestry crew",
  sidewalk: "CDOT sidewalk crew",
};
export const TREATMENT_LABEL: Record<Treatment, string> = {
  resurface: "Resurface the block",
  patch: "Patch only",
  ramps: "Replace corner ramps",
  lights: "Replace streetlights",
  trees: "Remove and replant parkway trees",
  sidewalk: "Replace sidewalk squares",
};

/** Unit prices by item (the unit_costs table when the server has it; UNIT_COSTS otherwise). */
export type UnitCostTable = Partial<Record<UnitKey, number>>;

/**
 * Price a treatment IN CODE: quantity × unit cost per line, + 10% contingency, × the treatment's
 * calibration factor; low/high from the calibration range. The model never sets a price.
 */
export function estimate(
  treatment: Treatment,
  quantities: Partial<Record<UnitKey, number>>,
  unitCosts?: UnitCostTable | undefined,
): Estimate {
  const lines = (Object.keys(quantities) as UnitKey[])
    .filter((key) => key in UNIT_COSTS)
    .map((key) => {
      const qty = quantities[key] ?? 0;
      const u = UNIT_COSTS[key];
      const cost = unitCosts?.[key] ?? u.cost;
      return { key, label: u.label, unit: u.unit, qty, unitCost: cost, total: qty * cost };
    });
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const contingency = Math.round(subtotal * CONTINGENCY);
  const c = CALIBRATION[treatment];
  const total = Math.round((subtotal + contingency) * c.factor);
  return { lines, subtotal, contingency, total, low: Math.round(total * c.low), high: Math.round(total * c.high) };
}

export function blockForMarker(markerId: string) {
  return BLOCKS.find((b) => b.markerIds.includes(markerId));
}
