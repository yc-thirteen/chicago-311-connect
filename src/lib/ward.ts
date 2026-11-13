/**
 * Ward console data: demo blocks, unit costs, and the estimate math (SPEC §7.3–7.5).
 * The AI picks the treatment and quantities; prices always come from UNIT_COSTS, never the model.
 * Everything here is Simulated / Assumption until the 311 import and unit_costs table exist.
 */
import type { Category } from "./demo-content";

export type UnitKey = "overlay" | "markings" | "ada" | "patch";
export const UNIT_COSTS: Record<UnitKey, { label: string; unit: string; cost: number }> = {
  overlay: { label: "Mill 2 in. and overlay", unit: "sq yd", cost: 42 },
  markings: { label: "Pavement markings", unit: "block", cost: 3_500 },
  ada: { label: "ADA ramp", unit: "ramp", cost: 6_000 },
  patch: { label: "Pothole patch", unit: "block", cost: 2_100 },
};
export const UNIT_COST_SOURCE = "Prototype assumption";
export const CONTINGENCY = 0.1;

export type Treatment = "resurface" | "patch" | "ramps";
/**
 * Calibration (SPEC §7.5): factor = median(actual / estimate) over the last 20 finished jobs of
 * this treatment; range = the interquartile range of the same ratios. From simulated job history.
 */
export const CALIBRATION: Record<Treatment, { factor: number; low: number; high: number; jobs: number }> = {
  resurface: { factor: 1.02, low: 0.93, high: 1.085, jobs: 20 },
  patch: { factor: 1.1, low: 0.85, high: 1.3, jobs: 20 },
  ramps: { factor: 1.0, low: 0.95, high: 1.07, jobs: 14 },
};

export type Block = {
  id: string;
  name: string;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  reports: Partial<Record<Category, number>>;
  residentPhotos: number;
  cityReports: number;
  avgDaysWaiting: number;
  residents: number;
  /** Demo markers inside this block; links the console to resident reports. */
  markerIds: string[];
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
    name: "S Woodlawn Ave, 5800 block",
    bbox: [-87.5972, 41.7877, -87.5956, 41.7898],
    reports: { pothole: 17, sidewalk: 5, streetlight: 3 },
    residentPhotos: 6,
    cityReports: 19,
    avgDaysWaiting: 23,
    residents: 410,
    markerIds: ["m1"],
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
    name: "S Ellis Ave, 5500 block",
    bbox: [-87.6021, 41.7932, -87.6005, 41.7953],
    reports: { pothole: 9, sidewalk: 2 },
    residentPhotos: 4,
    cityReports: 7,
    avgDaysWaiting: 31,
    residents: 280,
    markerIds: ["m3"],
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
    name: "S Dorchester Ave, 5600 block",
    bbox: [-87.5924, 41.7914, -87.5908, 41.7934],
    reports: { streetlight: 4, pothole: 2 },
    residentPhotos: 3,
    cityReports: 4,
    avgDaysWaiting: 12,
    residents: 230,
    markerIds: ["m2"],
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
    name: "E 53rd St, 1500 block",
    bbox: [-87.5895, 41.799, -87.5868, 41.8001],
    reports: { trash: 3, graffiti: 1 },
    residentPhotos: 2,
    cityReports: 3,
    avgDaysWaiting: 6,
    residents: 520,
    markerIds: ["m4"],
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
    name: "S University Ave, 5900 block",
    bbox: [-87.5988, 41.7859, -87.5972, 41.7879],
    reports: { rodents: 2, sidewalk: 3 },
    residentPhotos: 1,
    cityReports: 4,
    avgDaysWaiting: 9,
    residents: 190,
    markerIds: ["m7"],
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
    name: "S Lake Park Ave, 5500 block",
    bbox: [-87.5888, 41.7933, -87.5866, 41.7953],
    reports: { ice: 5, pothole: 2 },
    residentPhotos: 2,
    cityReports: 3,
    avgDaysWaiting: 4,
    residents: 640,
    markerIds: ["m6"],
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

export function estimate(treatment: Treatment, quantities: Partial<Record<UnitKey, number>>): Estimate {
  const lines = (Object.keys(quantities) as UnitKey[]).map((key) => {
    const qty = quantities[key] ?? 0;
    const u = UNIT_COSTS[key];
    return { key, label: u.label, unit: u.unit, qty, unitCost: u.cost, total: qty * u.cost };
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
