/**
 * Urgency score (AI Priority Queue). A transparent formula with NO AI calls at ranking time. Its
 * only AI inputs were read ONCE when a report came in: the photo severity (analyze-photo) and the
 * safety score (safety-score, the team's "Jev"). The SQL view `report_priority`
 * (docs/sql/011_urgency.sql) computes the same numbers per report.
 *
 * score 0–100 = Σ weight[c] × component[c], weights normalized to sum to 100, each component 0..1:
 *   severity  25  = severity / 5, read from the photos (1–5)
 *   reports   20  = min(1, ln(1 + reports) / ln(1 + REPORTS_CAP))   log-scaled and capped, so one
 *                   very active block can't dominate (20 reports already scores the full 20 points)
 *   waiting   15  = min(1, days waiting / WAITING_CAP_DAYS)
 *   safety    20  = the strongest safety signal: school zone 1, dark crosswalk 0.9, bike lane 0.8,
 *                   park 0.8, station 0.7 (places within 150 m, src/lib/places.ts), or the AI
 *                   safety score (0–1) when that is higher
 *   petition  10  = min(1, neighbor signatures / PETITION_FULL)
 *   disputed  10  = 1 if the City said complete but neighbors say it is still broken
 * Urgent = score ≥ URGENT_SCORE (70). The same formula ranks single reports (src/lib/priority-seed.ts)
 * and whole repair projects (src/lib/priority-queue.ts).
 */
import type { Category, ReportStatus } from "./demo-content";
import { PLACE_KIND_WEIGHT, type NearPlace } from "./places";

export type HazardTo = "cars" | "bikes" | "pedestrians";
export type Component = "severity" | "reports" | "waiting" | "safety" | "petition" | "disputed";
export type Weights = Record<Component, number>;
export type ReasonSource = "ai_photo" | "ai_safety" | "city_data" | "neighbors" | "places" | "status";

export const COMPONENTS: Component[] = ["severity", "reports", "waiting", "safety", "petition", "disputed"];

/** Default weights (priority_weights table, docs/sql/011_urgency.sql). They sum to 100. */
export const DEFAULT_WEIGHTS: Weights = { severity: 25, reports: 20, waiting: 15, safety: 20, petition: 10, disputed: 10 };

export const URGENT_SCORE = 70;
/** Reports at which the reports component saturates (log scale below it). */
export const REPORTS_CAP = 20;
/** Days waiting at which the waiting component saturates. */
export const WAITING_CAP_DAYS = 60;
/** Signatures for a full petition (SPEC §7.7: petitions are sent at 8). */
export const PETITION_FULL = 8;

/** Safety signal strengths (0–1). Kids walking to school count most. */
export const SAFETY_SIGNAL = { school: PLACE_KIND_WEIGHT.school, darkCrosswalk: 0.9, bikeLane: 0.8, park: PLACE_KIND_WEIGHT.park, station: PLACE_KIND_WEIGHT.station } as const;

/** Label and where the fact comes from. Severity and the AI safety score are the AI-read inputs. */
export const COMPONENT_META: Record<Component, { label: string; short: string; source: ReasonSource; sourceLabel: string }> = {
  severity: { label: "Severity from photos", short: "Severity", source: "ai_photo", sourceLabel: "AI read the photo" },
  reports: { label: "Number of reports", short: "Reports", source: "city_data", sourceLabel: "Residents + City of Chicago data" },
  waiting: { label: "Days waiting", short: "Waiting", source: "city_data", sourceLabel: "City of Chicago data" },
  safety: { label: "Safety risk", short: "Safety", source: "places", sourceLabel: "Map data" },
  petition: { label: "Neighbor petition", short: "Petition", source: "neighbors", sourceLabel: "Neighbors" },
  disputed: { label: "Said complete, still broken", short: "Disputed", source: "status", sourceLabel: "Neighbor photos" },
};

/** What the urgency formula needs, for a single report or a whole repair project. */
export type UrgencyInput = {
  id: string;
  /** 1–5 read from the photos at intake; null when no photo was read. */
  severity: number | null;
  /** Open reports (a project: every report on the block; a report: the neighbors on it). */
  reports: number;
  /** Days the oldest open report has waited. */
  daysWaiting: number;
  /** Sensitive places within 150 m, nearest first. */
  places: NearPlace[];
  bikeLane: boolean;
  darkCrosswalk: boolean;
  /** 0–1 from the safety score; null until scored. */
  safetyScore: number | null;
  signatures: number;
  /** City said complete, neighbors say still broken. */
  disputed: boolean;
  /** Distinct "still broken" photos (for the wording only). */
  stillBroken: number;
};

export type Reason = {
  component: Component;
  points: number;
  /** Chip text: "Safety risk", "Petition · 8 neighbors", "Waiting 23 days". */
  text: string;
  /** One more detail for the tooltip / breakdown: "Bike lane", "Near Ray school". */
  detail: string;
  source: ReasonSource;
  sourceLabel: string;
  /** True when the value came from an AI call: only these reasons carry the AiChip. */
  ai: boolean;
};

export type UrgencyResult = {
  id: string;
  score: number;
  /** Points per component (weight × value), one decimal; they sum to ≈ score. */
  points: Record<Component, number>;
  /** Max points per component under the current weights (the normalized weights). */
  max: Record<Component, number>;
  components: Record<Component, number>;
  urgent: boolean;
  /** Reasons with points > 0, biggest first. */
  reasons: Reason[];
};

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
const round1 = (x: number) => Math.round(x * 10) / 10;
const n = (x: number) => Math.round(x).toLocaleString("en-US");

/** Words for a 0–1 safety score: High ≥ 0.75, Moderate ≥ 0.4, else Low. */
export function safetyLevel(score: number): "High" | "Moderate" | "Low" {
  return score >= 0.75 ? "High" : score >= 0.4 ? "Moderate" : "Low";
}

/** Scale weights so they sum to 100 (negative weights count as 0). */
export function normalizeWeights(w: Weights): Weights {
  const pos = Object.fromEntries(COMPONENTS.map((c) => [c, Math.max(0, Number(w[c]) || 0)])) as Weights;
  const total = COMPONENTS.reduce((s, c) => s + pos[c], 0);
  if (total === 0) return Object.fromEntries(COMPONENTS.map((c) => [c, 0])) as Weights;
  return Object.fromEntries(COMPONENTS.map((c) => [c, (pos[c] * 100) / total])) as Weights;
}

type SafetySignal = { value: number; detail: string; ai: boolean };

/** Every safety signal on the input, strongest first. */
export function safetySignals(u: UrgencyInput): SafetySignal[] {
  const out: SafetySignal[] = [];
  for (const p of u.places) {
    const value = PLACE_KIND_WEIGHT[p.kind];
    out.push({ value, detail: p.kind === "school" ? `School zone: ${p.label}` : `Near ${p.label}`, ai: false });
  }
  if (u.darkCrosswalk) out.push({ value: SAFETY_SIGNAL.darkCrosswalk, detail: "Dark crosswalk", ai: false });
  if (u.bikeLane) out.push({ value: SAFETY_SIGNAL.bikeLane, detail: "Bike lane", ai: false });
  if (u.safetyScore != null && Number.isFinite(u.safetyScore) && u.safetyScore > 0)
    out.push({ value: clamp01(u.safetyScore), detail: `${safetyLevel(u.safetyScore)} risk in the AI safety check`, ai: true });
  // Stable: strongest first; on a tie, map facts before the AI score.
  return out.sort((a, b) => b.value - a.value || Number(a.ai) - Number(b.ai));
}

/** A safety-risk location: a school zone, a bike lane, a dark crosswalk, or a High AI safety score. */
export function isSafetyRisk(u: UrgencyInput): boolean {
  return u.places.some((p) => p.kind === "school") || u.bikeLane || u.darkCrosswalk || (u.safetyScore ?? 0) >= 0.75;
}

export function componentsFor(u: UrgencyInput): Record<Component, number> {
  return {
    severity: clamp01((u.severity ?? 0) / 5),
    reports: clamp01(Math.log(1 + Math.max(0, u.reports)) / Math.log(1 + REPORTS_CAP)),
    waiting: clamp01(Math.max(0, u.daysWaiting) / WAITING_CAP_DAYS),
    safety: safetySignals(u)[0]?.value ?? 0,
    petition: clamp01(Math.max(0, u.signatures) / PETITION_FULL),
    disputed: u.disputed ? 1 : 0,
  };
}

function waitingText(days: number) {
  if (days < 1) {
    const h = Math.max(1, Math.round(days * 24));
    return `Waiting ${n(h)} ${h === 1 ? "hour" : "hours"}`;
  }
  const d = Math.round(days);
  return `Waiting ${n(d)} ${d === 1 ? "day" : "days"}`;
}

function reasonFor(c: Component, u: UrgencyInput): { text: string; detail: string; ai: boolean; sourceLabel: string } {
  const meta = COMPONENT_META[c];
  switch (c) {
    case "severity": {
      const s = u.severity ?? 0;
      return {
        text: s >= 4 ? "Severe damage in photos" : s >= 3 ? "Moderate damage in photos" : "Minor damage in photos",
        detail: `Severity ${n(s)} of 5`,
        ai: true,
        sourceLabel: meta.sourceLabel,
      };
    }
    case "reports":
      return { text: `${n(u.reports)} ${Math.round(u.reports) === 1 ? "report" : "reports"}`, detail: "Residents and City records", ai: false, sourceLabel: meta.sourceLabel };
    case "waiting":
      return { text: waitingText(u.daysWaiting), detail: "Oldest open report", ai: false, sourceLabel: meta.sourceLabel };
    case "safety": {
      const top = safetySignals(u)[0];
      return {
        text: "Safety risk",
        detail: top?.detail ?? "",
        ai: !!top?.ai,
        sourceLabel: top?.ai ? "AI safety check" : meta.sourceLabel,
      };
    }
    case "petition":
      return {
        text: `Petition · ${n(u.signatures)} ${Math.round(u.signatures) === 1 ? "neighbor" : "neighbors"}`,
        detail: `${n(u.signatures)} of ${n(PETITION_FULL)} signatures`,
        ai: false,
        sourceLabel: meta.sourceLabel,
      };
    case "disputed":
      return {
        text: "Marked complete but still broken",
        detail:
          u.stillBroken > 0
            ? `${n(u.stillBroken)} "still broken" ${u.stillBroken === 1 ? "photo" : "photos"} from neighbors`
            : "Neighbors say it is still broken",
        ai: false,
        sourceLabel: meta.sourceLabel,
      };
  }
}

export function scoreUrgency(u: UrgencyInput, weights: Weights = DEFAULT_WEIGHTS): UrgencyResult {
  const w = normalizeWeights(weights);
  const components = componentsFor(u);
  const raw = Object.fromEntries(COMPONENTS.map((c) => [c, w[c] * components[c]])) as Record<Component, number>;
  const points = Object.fromEntries(COMPONENTS.map((c) => [c, round1(raw[c])])) as Record<Component, number>;
  const score = Math.round(COMPONENTS.reduce((s, c) => s + raw[c], 0));
  const reasons: Reason[] = COMPONENTS.filter((c) => raw[c] > 0)
    .sort((a, b) => raw[b] - raw[a] || COMPONENTS.indexOf(a) - COMPONENTS.indexOf(b))
    .map((c) => ({ component: c, points: points[c], source: COMPONENT_META[c].source, ...reasonFor(c, u) }))
    .map((r) => (r.component === "safety" && r.ai ? { ...r, source: "ai_safety" as const } : r));
  return { id: u.id, score, points, max: w, components, urgent: score >= URGENT_SCORE, reasons };
}

/**
 * The ONE reason chip a queue row shows: the most telling fact, not just the biggest number.
 * In order: still broken after "complete", a petition, a safety risk, severe damage (4–5 of 5),
 * a long wait (30+ days); otherwise the reason with the most points.
 */
export function chipReason(res: Pick<UrgencyResult, "reasons" | "components">): Reason | undefined {
  const find = (c: Component) => res.reasons.find((r) => r.component === c);
  return (
    find("disputed") ??
    find("petition") ??
    find("safety") ??
    (res.components.severity >= 0.8 ? find("severity") : undefined) ??
    (res.components.waiting >= 0.5 ? find("waiting") : undefined) ??
    res.reasons[0]
  );
}

/** The reason as a clause for "ranks first … mainly because {clause}". */
export function becauseClause(r: Reason): string {
  switch (r.component) {
    case "disputed":
      return "the City marked it complete but neighbors say it is still broken";
    case "petition":
      return `${r.text.replace(/^Petition · /, "")} signed a petition`;
    case "safety":
      return r.detail ? `it is a safety risk (${r.detail.charAt(0).toLowerCase()}${r.detail.slice(1)})` : "it is a safety risk";
    case "severity":
      return `the photos show ${r.text.replace(/ in photos$/, "").toLowerCase()} (${r.detail.toLowerCase()})`;
    case "reports":
      return `${r.text} came in`;
    case "waiting":
      return `its oldest report has been ${r.text.toLowerCase()}`;
  }
}

// ---------------------------------------------------------------------------
// Single reports (map flags, priority-brief, the SQL view mirror)
// ---------------------------------------------------------------------------

export type PriorityInput = {
  id: string;
  category: Category;
  status: ReportStatus;
  /** 1–5 from analyze-photo; null when no photo was read. */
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

export type PriorityResult = UrgencyResult & {
  /** Plain-language rule that made it urgent ("Score 70 or more"), empty when not urgent. */
  urgentRules: string[];
};

/** A report as urgency input: bike lane = risk to bikes; dark crosswalk = a light out where people walk. */
export function urgencyInputForReport(r: PriorityInput): UrgencyInput {
  return {
    id: r.id,
    severity: r.severity,
    reports: Math.max(1, r.neighbors),
    daysWaiting: r.daysOpen,
    places: r.nearPlaces,
    bikeLane: r.hazardTo === "bikes",
    darkCrosswalk: r.category === "streetlight" && r.hazardTo === "pedestrians",
    safetyScore: r.safetyScore ?? null,
    signatures: r.signatures,
    disputed: r.status === "disputed" || (r.status === "city_complete" && r.stillBrokenVerifications > 0),
    stillBroken: r.stillBrokenVerifications,
  };
}

export function scoreReport(r: PriorityInput, weights: Weights = DEFAULT_WEIGHTS): PriorityResult {
  const res = scoreUrgency(urgencyInputForReport(r), weights);
  return { ...res, urgentRules: res.urgent ? [`Score ${URGENT_SCORE} or more`] : [] };
}

/** Sorted by score, then days open, then id (stable for equal rows). */
export function rankReports(
  reports: PriorityInput[],
  weights: Weights = DEFAULT_WEIGHTS,
): (PriorityResult & { input: PriorityInput })[] {
  return reports
    .map((r) => ({ ...scoreReport(r, weights), input: r }))
    .sort((a, b) => b.score - a.score || b.input.daysOpen - a.input.daysOpen || a.id.localeCompare(b.id, "en-US"));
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
    r.safetyScore != null && Number.isFinite(r.safetyScore) ? Math.round(r.safetyScore * 100) : null,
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
