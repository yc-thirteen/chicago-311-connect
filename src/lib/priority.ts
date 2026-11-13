/**
 * Ward priority score (SPEC §7.8). A transparent formula with NO AI calls. Its only AI input is the
 * danger component: the report's `safetyScore` (0–1, safety-score, read once when the report is
 * created), or, before that exists, `severity` + `hazardTo` read once from the photo at intake.
 * The SQL view `report_priority` (docs/sql/006_ai_features.sql) computes exactly the same numbers.
 *
 * score 0–100 = Σ weight[c] × component[c], with weights normalized to sum to 100 and every
 * component normalized to 0..1:
 *   danger    = min(1, safetyScore × hazard multiplier)  pedestrians 1.3, bikes 1.2, cars 1.0
 *               (falls back to min(1, severity/5 × multiplier) while safetyScore is null)
 *   place     = kind weight of the nearest sensitive place within 150 m (school 1, park 0.8, station 0.7)
 *   trust     = 1 if the report is disputed (City said done, neighbors say no)
 *   overdue   = min(daysOpen / typicalDays, 3) / 3
 *   community = min(1, ln(1 + neighbors + signatures) / ln(1 + COMMUNITY_CAP))
 *   hazard    = 1 if ice/snow while a weather alert is active
 * Urgent (hard rules, independent of the score): severity 5 with pedestrians at risk; ≥3 distinct
 * "still broken" verifications on a City-complete or disputed report; ice/snow on an arterial
 * during an active alert; open more than 2× the typical days for its type.
 */
import type { Category, ReportStatus } from "./demo-content";
import { PLACE_KIND_WEIGHT, type NearPlace } from "./places";
import { usuallyLabel } from "./typical-days";

export type HazardTo = "cars" | "bikes" | "pedestrians";
export type Component = "danger" | "trust" | "overdue" | "place" | "community" | "hazard";
export type Weights = Record<Component, number>;
export type ReasonSource = "ai_photo" | "city_data" | "neighbors" | "places" | "weather" | "status";

export const COMPONENTS: Component[] = ["danger", "trust", "overdue", "place", "community", "hazard"];

/** Ward defaults (priority_weights table). */
export const DEFAULT_WEIGHTS: Weights = { danger: 30, trust: 20, overdue: 20, place: 15, community: 10, hazard: 5 };

export const HAZARD_MULTIPLIER: Record<HazardTo, number> = { pedestrians: 1.3, bikes: 1.2, cars: 1.0 };
/** Neighbors + signatures at which the community component saturates. */
export const COMMUNITY_CAP = 20;
export const OVERDUE_CAP = 3;
export const URGENT_STILL_BROKEN = 3;
export const URGENT_OVERDUE_RATIO = 2;

/**
 * How each component is shown: label, a design-token color for the stacked bar, and where the
 * fact comes from. Only `danger` comes from AI ("AI read the photo"); the UI puts the AiChip on it.
 */
export const COMPONENT_META: Record<Component, { label: string; color: string; source: ReasonSource; sourceLabel: string }> = {
  danger: { label: "Danger", color: "var(--flag-red)", source: "ai_photo", sourceLabel: "AI read the photo" },
  trust: { label: "Disputed", color: "var(--ink)", source: "status", sourceLabel: "Neighbor photos" },
  overdue: { label: "Overdue", color: "var(--steel)", source: "city_data", sourceLabel: "City of Chicago data" },
  place: { label: "Near a school or park", color: "var(--lake)", source: "places", sourceLabel: "Nearby places" },
  community: { label: "Neighbors", color: "var(--marigold)", source: "neighbors", sourceLabel: "Neighbors" },
  hazard: { label: "Weather hazard", color: "var(--flag-blue)", source: "weather", sourceLabel: "Weather alert" },
};

export type PriorityInput = {
  id: string;
  category: Category;
  status: ReportStatus;
  /** 1–5 from analyze-photo; null when no photo was read (voice reports score 0 danger). */
  severity: number | null;
  hazardTo: HazardTo | null;
  /** 0–1 "Is this a safety risk to people?" from safety-score; null/undefined until scored. */
  safetyScore?: number | null | undefined;
  srType: string | null;
  daysOpen: number;
  /** Median days to close for this sr_type (City of Chicago data); null if unknown. */
  typicalDays: number | null;
  /** Distinct neighbors on the report (reporter + +1s). */
  neighbors: number;
  signatures: number;
  /** Distinct devices that sent a "still broken" photo. */
  stillBrokenVerifications: number;
  /** Sensitive places within 150 m, nearest first (see placesNear). */
  nearPlaces: NearPlace[];
  onArterial: boolean;
  weatherAlertActive: boolean;
};

export type Reason = {
  component: Component;
  points: number;
  text: string;
  source: ReasonSource;
  /** Where the fact came from, for the chip ("AI safety check", "AI read the photo", …). */
  sourceLabel: string;
  /** True when the value came from an AI call: only these reasons carry the AiChip. */
  ai: boolean;
};

/** Words for a 0–1 safety score: High ≥ 0.75, Moderate ≥ 0.4, else Low. */
export function safetyLevel(score: number): "High" | "Moderate" | "Low" {
  return score >= 0.75 ? "High" : score >= 0.4 ? "Moderate" : "Low";
}
const hasSafety = (r: PriorityInput) => r.safetyScore != null && Number.isFinite(r.safetyScore);

export type PriorityResult = {
  id: string;
  score: number;
  /** Points per component (weight × normalized value), one decimal; they sum to ≈ score. */
  points: Record<Component, number>;
  components: Record<Component, number>;
  urgent: boolean;
  /** Plain-language hard rules that fired. */
  urgentRules: string[];
  /** Reasons with points > 0, ordered by contribution. */
  reasons: Reason[];
};

const isWinter = (c: Category) => c === "ice" || c === "snow";
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const round1 = (x: number) => Math.round(x * 10) / 10;
const n = (x: number) => x.toLocaleString("en-US");

/** Scale weights so they sum to 100 (negative weights count as 0). */
export function normalizeWeights(w: Weights): Weights {
  const pos = Object.fromEntries(COMPONENTS.map((c) => [c, Math.max(0, w[c] ?? 0)])) as Weights;
  const total = COMPONENTS.reduce((s, c) => s + pos[c], 0);
  if (total === 0) return Object.fromEntries(COMPONENTS.map((c) => [c, 0])) as Weights;
  return Object.fromEntries(COMPONENTS.map((c) => [c, (pos[c] * 100) / total])) as Weights;
}

export function componentsFor(r: PriorityInput): Record<Component, number> {
  const sev = r.severity ?? 0;
  const mult = r.hazardTo ? HAZARD_MULTIPLIER[r.hazardTo] : 1;
  const risk = hasSafety(r) ? clamp01(r.safetyScore!) : sev / 5;
  const nearest = r.nearPlaces[0];
  const placeWeight = r.nearPlaces.reduce((m, p) => Math.max(m, PLACE_KIND_WEIGHT[p.kind]), 0);
  return {
    danger: clamp01(risk * mult),
    place: nearest ? placeWeight : 0,
    trust: r.status === "disputed" ? 1 : 0,
    overdue: r.typicalDays && r.typicalDays > 0 ? Math.min(r.daysOpen / r.typicalDays, OVERDUE_CAP) / OVERDUE_CAP : 0,
    community: clamp01(Math.log(1 + Math.max(0, r.neighbors) + Math.max(0, r.signatures)) / Math.log(1 + COMMUNITY_CAP)),
    hazard: isWinter(r.category) && r.weatherAlertActive ? 1 : 0,
  };
}

function reasonText(c: Component, r: PriorityInput): string {
  switch (c) {
    case "danger": {
      const who = r.hazardTo === "pedestrians" ? "people walking" : r.hazardTo === "bikes" ? "bikes" : r.hazardTo === "cars" ? "cars" : null;
      if (hasSafety(r)) {
        const level = safetyLevel(r.safetyScore!);
        return who ? `${level} safety risk to ${who}` : `${level} safety risk`;
      }
      return who ? `Severity ${n(r.severity ?? 0)} of 5, risk to ${who}` : `Severity ${n(r.severity ?? 0)} of 5`;
    }
    case "trust":
      return r.stillBrokenVerifications > 0
        ? `City said fixed, ${n(r.stillBrokenVerifications)} ${r.stillBrokenVerifications === 1 ? "neighbor says" : "neighbors say"} no`
        : "City said fixed, neighbors say no";
    case "overdue": {
      const usual = usuallyLabel(r.typicalDays ?? 0);
      if (r.daysOpen < 1) {
        const h = Math.max(1, Math.round(r.daysOpen * 24));
        return `Open ${n(h)} ${h === 1 ? "hour" : "hours"} (${usual})`;
      }
      const d = Math.round(r.daysOpen);
      return `Open ${n(d)} ${d === 1 ? "day" : "days"} (${usual})`;
    }
    case "place":
      return `Near ${r.nearPlaces[0]?.label ?? "a school or park"}`;
    case "community":
      return r.signatures > 0
        ? `${n(r.neighbors)} neighbors on this, ${n(r.signatures)} signed`
        : `${n(r.neighbors)} ${r.neighbors === 1 ? "neighbor" : "neighbors"} on this`;
    case "hazard":
      return "Ice during a weather alert";
  }
}

export function urgentRulesFor(r: PriorityInput): string[] {
  const rules: string[] = [];
  if ((r.severity ?? 0) >= 5 && r.hazardTo === "pedestrians") rules.push("Severity 5 with people walking at risk");
  if ((r.status === "city_complete" || r.status === "disputed") && r.stillBrokenVerifications >= URGENT_STILL_BROKEN)
    rules.push(`City said fixed, ${n(r.stillBrokenVerifications)} neighbors say no`);
  if (isWinter(r.category) && r.onArterial && r.weatherAlertActive) rules.push("Ice on a main road during a weather alert");
  if (r.typicalDays && r.typicalDays > 0 && r.daysOpen > URGENT_OVERDUE_RATIO * r.typicalDays)
    rules.push(`Open more than twice as long as usual`);
  return rules;
}

export function scoreReport(r: PriorityInput, weights: Weights = DEFAULT_WEIGHTS): PriorityResult {
  const w = normalizeWeights(weights);
  const components = componentsFor(r);
  const points = Object.fromEntries(COMPONENTS.map((c) => [c, round1(w[c] * components[c])])) as Record<Component, number>;
  const raw = COMPONENTS.reduce((s, c) => s + w[c] * components[c], 0);
  const reasons: Reason[] = COMPONENTS.filter((c) => w[c] * components[c] > 0)
    .map((c) => ({
      component: c,
      points: points[c],
      text: reasonText(c, r),
      source: COMPONENT_META[c].source,
      sourceLabel: c === "danger" ? (hasSafety(r) ? "AI safety check" : "AI read the photo") : COMPONENT_META[c].sourceLabel,
      ai: c === "danger",
      raw: w[c] * components[c],
    }))
    .sort((a, b) => b.raw - a.raw || COMPONENTS.indexOf(a.component) - COMPONENTS.indexOf(b.component))
    .map(({ raw: _raw, ...rest }) => rest);
  const urgentRules = urgentRulesFor(r);
  return { id: r.id, score: Math.round(raw), points, components, urgent: urgentRules.length > 0, urgentRules, reasons };
}

/** Sorted: urgent first, then score, then days open, then id (stable for equal rows). */
export function rankReports(
  reports: PriorityInput[],
  weights: Weights = DEFAULT_WEIGHTS,
): (PriorityResult & { input: PriorityInput })[] {
  return reports
    .map((r) => ({ ...scoreReport(r, weights), input: r }))
    .sort(
      (a, b) =>
        Number(b.urgent) - Number(a.urgent) ||
        b.score - a.score ||
        b.input.daysOpen - a.input.daysOpen ||
        a.id.localeCompare(b.id, "en-US"),
    );
}

/**
 * Stable hash of the fields that change a report's priority. priority-brief reuses its saved
 * sentence until this changes. FNV-1a, isomorphic (no crypto API needed).
 */
export function priorityHash(r: PriorityInput): string {
  const key = JSON.stringify([
    r.id,
    r.category,
    r.status,
    r.severity,
    r.hazardTo,
    hasSafety(r) ? Math.round(r.safetyScore! * 100) : null,
    r.srType,
    Math.floor(r.daysOpen),
    r.typicalDays,
    r.neighbors,
    r.signatures,
    r.stillBrokenVerifications,
    r.nearPlaces.map((p) => p.id),
    r.onArterial,
    r.weatherAlertActive,
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
