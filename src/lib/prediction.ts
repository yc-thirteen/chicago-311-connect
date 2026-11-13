/**
 * Repair cost and time prediction that learns from completed City repairs. CONTRACT by the
 * orchestrator (agreed interface between Subagent J, who implements it, and Subagent I, whose
 * work order card and AI Priority Queue call it). Keep the names and types.
 *
 * Method (J): nearest neighbors over src/lib/repair-history.ts on type, size and season; cost and
 * time ranges from the quantiles of the matches, corrected by the calibration factor (SPEC §7.5);
 * confidence from the number of matches and their spread. Pure and synchronous, no AI call, no
 * network: safe to call for every row of the queue on every render (memoize on input).
 */
import type { CompletedRepair, RepairType } from "./repair-history";

export type Season = "winter" | "spring" | "summer" | "fall";

export type PredictionInput = {
  type: RepairType;
  /** Size in the type's main unit (same unit as CompletedRepair.size for that type). */
  size: number;
  /** Planned month (1–12) for the season match; default: the current month. */
  month?: number | undefined;
  /** Optional extra context for display only. */
  location?: string | undefined;
};

export type Prediction = {
  /** Cost range in dollars (rounded to the nearest $1K), e.g. 104000–121000. */
  costLow: number;
  costHigh: number;
  /** Point estimate used for totals (the median after calibration). */
  costMid: number;
  /** Days on site (crew working at the location), range and point. */
  daysOnSiteLow: number;
  daysOnSiteHigh: number;
  daysOnSite: number;
  /** Working days from start to finish (incl. permits, curing, return visits). */
  workingDaysTotal: number;
  confidence: "high" | "medium" | "low";
  /** Number of similar past repairs used. */
  matches: number;
  /** Calibration factor applied (actual ÷ predicted over recent jobs of this type). */
  calibration: number;
  /** "Based on N similar past repairs (same type, similar size, same season)". */
  basis: string;
  /** The 3 most similar past jobs (with their actual cost and days). */
  similar: CompletedRepair[];
};

/** Implemented by Subagent J. Stub: a flat placeholder so callers compile. */
export function predictRepair(input: PredictionInput, _history?: CompletedRepair[]): Prediction {
  const mid = Math.round(input.size * 50);
  return {
    costLow: mid,
    costHigh: mid,
    costMid: mid,
    daysOnSiteLow: 1,
    daysOnSiteHigh: 1,
    daysOnSite: 1,
    workingDaysTotal: 1,
    confidence: "low",
    matches: 0,
    calibration: 1,
    basis: "Based on 0 similar past repairs",
    similar: [],
  };
}

/** React hook: predictRepair over the live history (re-runs when a repair is marked completed). */
export function usePrediction(input: PredictionInput | null): Prediction | null {
  return input ? predictRepair(input) : null;
}

/** "$104K–$121K" (en-US). */
export function formatCostRange(p: Pick<Prediction, "costLow" | "costHigh">): string {
  const k = (n: number) => `$${Math.round(n / 1000).toLocaleString("en-US")}K`;
  return p.costLow === p.costHigh ? k(p.costLow) : `${k(p.costLow)}–${k(p.costHigh)}`;
}

/** "3 days on site, 18 working days total". */
export function formatTime(p: Pick<Prediction, "daysOnSite" | "workingDaysTotal">): string {
  const d = (n: number, w: string) => `${n.toLocaleString("en-US")} ${n === 1 ? w : `${w}s`}`;
  return `${d(p.daysOnSite, "day")} on site, ${d(p.workingDaysTotal, "working day")} total`;
}
