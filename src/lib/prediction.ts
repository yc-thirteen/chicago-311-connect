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
import { useMemo } from "react";
import type { Block } from "./blocks";
import {
  getRepairHistory,
  useRepairHistory,
  type CompletedRepair,
  type RepairType,
} from "./repair-history";
import { SQFT_PER_RAMP, SQYD_PER_PATCH } from "./repair-history-seed";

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

// ---- Implementation (Subagent J) --------------------------------------------------------

/** Distance scales: one unit ≈ 28% larger/smaller, or 2 months apart, or ~3 years older. */
const SIZE_SCALE = 0.25;
const MONTH_SCALE = 2;
const AGE_PER_YEAR = 0.35;
/** Neighbors used: up to K_MAX within MAX_DISTANCE; never fewer than K_MIN if the type has them. */
const K_MAX = 20;
const K_MIN = 5;
const MAX_DISTANCE = 3;
/** Size elasticities when scaling a neighbor to the input size (economies of scale). */
const COST_ELASTICITY = 0.9;
const DAYS_ELASTICITY = 0.6;
const SPAN_ELASTICITY = 0.3;
/** Calibration window (SPEC §7.5): the last 20 completed jobs of the type. */
const CALIBRATION_JOBS = 20;
/** Only for a type with no history at all: all-in unit rates (Prototype assumption, blocks.ts). */
const FALLBACK_RATE: Record<RepairType, { cost: number; days: number; span: number }> = {
  road: { cost: 57, days: 1 / 900, span: 15 },
  streetlights: { cost: 3_600, days: 0.2, span: 8 },
  trees: { cost: 1_300, days: 0.17, span: 6 },
  sidewalks: { cost: 18, days: 1 / 600, span: 10 },
};

export function seasonOf(month: number): Season {
  return month === 12 || month <= 2
    ? "winter"
    : month <= 5
      ? "spring"
      : month <= 8
        ? "summer"
        : "fall";
}

const DAY_MS = 86_400_000;
const dayOf = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const monthOfIso = (iso: string) => Number(iso.slice(5, 7));

/** Working days (Mon–Fri) from start to finish, both inclusive. */
function workingDays(startIso: string, endIso: string) {
  let n = 0;
  for (let d = dayOf(startIso); d <= dayOf(endIso); d++) {
    const w = new Date(d * DAY_MS).getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return Math.max(1, n);
}

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}
const median = (xs: number[]) =>
  quantile(
    [...xs].sort((a, b) => a - b),
    0.5,
  );
const roundK = (n: number) => Math.max(1_000, Math.round(n / 1_000) * 1_000);

/**
 * Calibration factor (SPEC §7.5): median(actual ÷ predicted) over the last 20 completed jobs of
 * this type, clamped to 0.8–1.3. 1 when there is no history.
 */
export function calibrationFor(type: RepairType, history: CompletedRepair[]): number {
  const recent = history
    .filter((r) => r.type === type && r.predictedCost > 0)
    .slice(-CALIBRATION_JOBS);
  if (!recent.length) return 1;
  const f = median(recent.map((r) => r.actualCost / r.predictedCost));
  return Math.round(Math.min(1.3, Math.max(0.8, f)) * 100) / 100;
}

/** Similarity distance (lower = more similar): size on a log scale, month on a circle, age. */
function distance(input: { size: number; month: number }, r: CompletedRepair, newestDay: number) {
  const size = Math.abs(Math.log(Math.max(input.size, 0.1) / Math.max(r.size, 0.1))) / SIZE_SCALE;
  const dm = Math.abs(input.month - monthOfIso(r.completedOn));
  const month = Math.min(dm, 12 - dm) / MONTH_SCALE;
  const age = ((newestDay - dayOf(r.completedOn)) / 365) * AGE_PER_YEAR;
  return size + month + age;
}

const memo = new WeakMap<CompletedRepair[], Map<string, Prediction>>();

/**
 * Predict cost and time for a repair from the most similar completed repairs (pure, memoized per
 * history array). `history` defaults to the live store (seed + demo completions).
 */
export function predictRepair(
  input: PredictionInput,
  history: CompletedRepair[] = getRepairHistory(),
): Prediction {
  const month = input.month ?? new Date().getMonth() + 1;
  const size = Math.max(input.size, 0.1);
  const key = `${input.type}|${size}|${month}`;
  let cache = memo.get(history);
  const hit = cache?.get(key);
  if (hit) return hit;

  const sameType = history.filter((r) => r.type === input.type && r.size > 0 && r.actualCost > 0);
  const calibration = calibrationFor(input.type, history);
  let result: Prediction;

  if (!sameType.length) {
    const f = FALLBACK_RATE[input.type];
    const mid = roundK(size * f.cost * calibration);
    const days = Math.max(1, Math.round(1 + size * f.days));
    result = {
      costLow: roundK(mid * 0.8),
      costHigh: roundK(mid * 1.25),
      costMid: mid,
      daysOnSiteLow: days,
      daysOnSiteHigh: days + 1,
      daysOnSite: days,
      workingDaysTotal: Math.max(days, f.span),
      confidence: "low",
      matches: 0,
      calibration,
      basis: "No similar past repairs yet (unit-cost estimate)",
      similar: [],
    };
  } else {
    const newest = Math.max(...sameType.map((r) => dayOf(r.completedOn)));
    const ranked = sameType
      .map((r) => ({ r, d: distance({ size, month }, r, newest) }))
      .sort((a, b) => a.d - b.d || a.r.id.localeCompare(b.r.id));
    const close = ranked.filter((x) => x.d <= MAX_DISTANCE).slice(0, K_MAX);
    const used = close.length >= K_MIN ? close : ranked.slice(0, Math.min(K_MIN, ranked.length));

    const costs = used
      .map(({ r }) => r.actualCost * (size / r.size) ** COST_ELASTICITY)
      .sort((a, b) => a - b);
    const days = used
      .map(({ r }) => r.actualDays * (size / r.size) ** DAYS_ELASTICITY)
      .sort((a, b) => a - b);
    const spans = used.map(
      ({ r }) => workingDays(r.startedOn, r.completedOn) * (size / r.size) ** SPAN_ELASTICITY,
    );

    const p20 = quantile(costs, 0.2) * calibration;
    const p50 = quantile(costs, 0.5) * calibration;
    const p80 = quantile(costs, 0.8) * calibration;
    const costMid = roundK(p50);
    const costLow = Math.min(roundK(p20), costMid);
    const costHigh = Math.max(roundK(p80), costMid);
    const daysOnSite = Math.max(1, Math.round(quantile(days, 0.5)));
    const daysOnSiteLow = Math.min(daysOnSite, Math.max(1, Math.round(quantile(days, 0.2))));
    const daysOnSiteHigh = Math.max(daysOnSite, Math.round(quantile(days, 0.8)));
    const workingDaysTotal = Math.max(daysOnSite, Math.round(median(spans)));

    const n = used.length;
    const spread = p50 > 0 ? (p80 - p20) / p50 : 1;
    const confidence: Prediction["confidence"] =
      n >= 15 && spread <= 0.35 ? "high" : n >= 8 && spread <= 0.7 ? "medium" : "low";
    result = {
      costLow,
      costHigh,
      costMid,
      daysOnSiteLow,
      daysOnSiteHigh,
      daysOnSite,
      workingDaysTotal,
      confidence,
      matches: n,
      calibration,
      basis: `Based on ${n.toLocaleString("en-US")} similar past ${n === 1 ? "repair" : "repairs"} (same type, similar size, same season)`,
      similar: used.slice(0, 3).map((x) => x.r),
    };
  }

  if (!cache) {
    cache = new Map();
    memo.set(history, cache);
  }
  cache.set(key, result);
  return result;
}

/** React hook: predictRepair over the live history (re-runs when a repair is marked completed). */
export function usePrediction(input: PredictionInput | null): Prediction | null {
  const history = useRepairHistory();
  const type = input?.type;
  const size = input?.size;
  const month = input?.month;
  return useMemo(
    () => (type && size !== undefined ? predictRepair({ type, size, month }, history) : null),
    [history, type, size, month],
  );
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "May 2027" → 5; undefined if it has no month name. */
export function monthFromLabel(label: string | undefined): number | undefined {
  const i = MONTHS.indexOf((label ?? "").trim().slice(0, 3).toLowerCase());
  return i >= 0 ? i + 1 : undefined;
}

/**
 * A console demo block (src/lib/blocks.ts) as a prediction input, in the history's units:
 * resurface → road, sq yd of overlay; patch → road, 50 sq yd per patch; ramps → sidewalks,
 * 350 sq ft per ADA ramp. `variant: "patch"` (the plan's patch-only option) → one patch.
 * Markings and ramps on a resurfacing job are folded into the all-in road rate.
 * lights → streetlights, lights; trees → trees, removals + plantings (each a tree job, as in the
 * history); sidewalk → sidewalks, sq ft of squares + 350 sq ft per ADA ramp.
 */
export function inputForBlock(block: Block, variant: "full" | "patch" = "full"): PredictionInput {
  const q = block.draft.quantities;
  const base = { month: monthFromLabel(block.draft.month), location: block.label ?? block.name };
  if (variant === "patch") return { type: "road", size: SQYD_PER_PATCH, ...base };
  switch (block.draft.treatment) {
    case "resurface":
      return { type: "road", size: q.overlay ?? (q.patch ?? 1) * SQYD_PER_PATCH, ...base };
    case "patch":
      return { type: "road", size: (q.patch ?? 1) * SQYD_PER_PATCH, ...base };
    case "ramps":
      return { type: "sidewalks", size: (q.ada ?? 1) * SQFT_PER_RAMP, ...base };
    case "lights":
      return { type: "streetlights", size: Math.max(1, q.light ?? 1), ...base };
    case "trees":
      return { type: "trees", size: Math.max(1, (q.removal ?? 0) + (q.planting ?? 0)), ...base };
    case "sidewalk":
      return { type: "sidewalks", size: Math.max(1, (q.sidewalk ?? 0) + (q.ada ?? 0) * SQFT_PER_RAMP), ...base };
  }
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
