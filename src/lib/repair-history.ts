/**
 * Completed City repairs, 2024–2026 (Simulated history). CONTRACT by the orchestrator:
 *   - Subagent J owns this file: it implements the deterministic seed (~400 jobs), the store
 *     (seed + jobs marked completed in the demo, persisted locally and/or via
 *     docs/sql/009_repair_history.sql) and the accuracy math.
 *   - Subagent I (prediction in the work order card, via src/lib/prediction.ts) and Subagent K
 *     (City Report tab) only READ through the exports below. Keep these names and types.
 */

export type RepairType = "road" | "streetlights" | "trees" | "sidewalks";

export const REPAIR_TYPE_LABEL: Record<RepairType, string> = {
  road: "Road",
  streetlights: "Streetlights",
  trees: "Trees",
  sidewalks: "Sidewalks",
};

export type CompletedRepair = {
  id: string;
  type: RepairType;
  /** Human-readable place, e.g. "S Woodlawn Ave, E 57th–58th St". */
  location: string;
  /** Map grouping for "Most repaired areas" / repeat locations (stable id per block or segment). */
  areaId: string;
  lat: number;
  lng: number;
  crew: string;
  /** Size in the type's main unit (sq yd of pavement, lights, trees, sq ft of sidewalk). */
  size: number;
  sizeUnit: string;
  quantities: Record<string, number>;
  /** ISO dates (yyyy-mm-dd). */
  reportedOn: string;
  startedOn: string;
  completedOn: string;
  predictedCost: number;
  actualCost: number;
  /** Days on site (construction time). */
  predictedDays: number;
  actualDays: number;
  /** Residents confirmed the fix with a photo. */
  verifiedByResidents: boolean;
  /** Date residents verified it (ISO), if they did. */
  verifiedOn?: string | undefined;
  /** "seed" = Simulated history; "demo" = marked completed in this demo session. */
  origin: "seed" | "demo";
};

export type QuarterAccuracy = {
  /** e.g. "2024 Q1" */
  quarter: string;
  /** Mean absolute % error of predicted vs actual cost for jobs completed that quarter. */
  costErrorPct: number;
  /** Mean absolute % error of predicted vs actual days on site. */
  timeErrorPct: number;
  jobs: number;
};

// ---- Implemented by Subagent J (stubs keep the app compiling meanwhile) ----

/** All completed repairs (seed + demo completions), oldest first. Reactive. */
export function useRepairHistory(): CompletedRepair[] {
  return [];
}

/** Non-React access (server fns, tests). */
export function getRepairHistory(): CompletedRepair[] {
  return [];
}

/** Add a demo completion ("Mark completed": enter actual cost and days). */
export function addCompletedRepair(_r: Omit<CompletedRepair, "id" | "origin">): CompletedRepair {
  throw new Error("Not implemented yet (Subagent J)");
}

/** Accuracy per quarter, COMPUTED from the history (never hard-coded). */
export function accuracyByQuarter(_history: CompletedRepair[]): QuarterAccuracy[] {
  return [];
}
