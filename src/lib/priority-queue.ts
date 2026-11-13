/**
 * AI Priority Queue: every candidate repair project (one per block with open reports), ranked by
 * the urgency score (src/lib/priority.ts) and priced by the repair prediction
 * (src/lib/prediction.ts, nearest neighbors over completed City repairs). Pure and deterministic,
 * no AI calls: safe to recompute on every render.
 *
 * A project's urgency input combines the block's own facts (Simulated, src/lib/blocks.ts) with the
 * live reports on it: worst photo severity, every open report (log-capped), the oldest wait, the
 * strongest safety signal (places within 150 m of the block, bike lane, dark crosswalk, AI safety
 * score), the biggest petition, and "City said complete, still broken".
 */
import { totalReports, type Block, type UnitKey } from "./blocks";
import type { DemoMarker } from "./demo-content";
import { distanceM, PLACES, PLACE_RADIUS_M, type NearPlace, type Place } from "./places";
import { inputForBlock, predictRepair, type Prediction, type PredictionInput } from "./prediction";
import type { CompletedRepair, RepairType } from "./repair-history";
import { SQFT_PER_RAMP, SQYD_PER_PATCH } from "./repair-history-seed";
import { becauseClause, chipReason, COMPONENTS, COMPONENT_META, isSafetyRisk, scoreUrgency, URGENT_SCORE, type PriorityInput, type UrgencyInput, type UrgencyResult, type Weights } from "./priority";
import type { PriorityBriefInput } from "./ai/brief";

export const PROJECT_TYPES: RepairType[] = ["road", "streetlights", "trees", "sidewalks"];

/**
 * Type colors: a categorical set validated with the dataviz checker on white (all pairs: CVD ΔE ≥ 12.1,
 * normal vision ΔE ≥ 17.4, every color ≥ 3:1). Never color alone: the type name sits next to the dot.
 * Red (problems), marigold (neighbors) and green (fixed together) stay out of it.
 */
export const TYPE_COLOR: Record<RepairType, string> = {
  road: "#5E4BA8",
  streetlights: "#8A5300",
  trees: "#7A9A2E",
  sidewalks: "#0086A0",
};

export type Project = {
  id: string;
  block: Block;
  type: RepairType;
  rank: number;
  input: UrgencyInput;
  urgency: UrgencyResult;
  prediction: Prediction;
};

/** Distance from a point to the block rectangle (0 inside), in meters. */
function distanceToBlock(p: { lat: number; lng: number }, b: Block) {
  const [w, s, e, n] = b.bbox;
  return distanceM(p, { lat: Math.min(Math.max(p.lat, s), n), lng: Math.min(Math.max(p.lng, w), e) });
}

/** Sensitive places within 150 m of the block's edge, nearest first. */
export function placesNearBlock(b: Block, places: Place[] = PLACES): NearPlace[] {
  return places
    .map((p) => ({ ...p, distanceM: distanceToBlock(p, b) }))
    .filter((p) => p.distanceM <= PLACE_RADIUS_M)
    .sort((a, b2) => a.distanceM - b2.distanceM);
}

/** Which block a report belongs to: listed in markerIds, else the block that contains it. */
export function blockIdOf(m: Pick<DemoMarker, "id" | "lat" | "lng">, blocks: Block[]): string | null {
  const listed = blocks.find((b) => b.markerIds.includes(m.id));
  if (listed) return listed.id;
  const inside = blocks.find((b) => m.lng >= b.bbox[0] && m.lng <= b.bbox[2] && m.lat >= b.bbox[1] && m.lat <= b.bbox[3]);
  return inside?.id ?? null;
}

/** The project's urgency input: the block's facts plus its live reports. */
export function projectUrgencyInput(b: Block, reports: PriorityInput[]): UrgencyInput {
  const max = (xs: number[]) => xs.reduce((m, x) => Math.max(m, x), 0);
  // Reports not listed on the block are new since the block counts were taken: each adds one.
  const extra = reports.filter((r) => !b.markerIds.includes(r.id)).length;
  const safety = reports.map((r) => r.safetyScore).filter((x): x is number => x != null && Number.isFinite(x));
  const sev = max([b.photoSeverity ?? 0, ...reports.map((r) => r.severity ?? 0)]);
  return {
    id: b.id,
    severity: sev > 0 ? sev : null,
    reports: totalReports(b) + extra,
    daysWaiting: max([b.oldestDays ?? b.avgDaysWaiting, ...reports.map((r) => r.daysOpen)]),
    places: placesNearBlock(b),
    bikeLane: !!b.bikeLane || reports.some((r) => r.hazardTo === "bikes"),
    darkCrosswalk: !!b.darkCrosswalk || reports.some((r) => r.category === "streetlight" && r.hazardTo === "pedestrians"),
    safetyScore: safety.length ? max(safety) : null,
    signatures: max([b.petitionSignatures ?? 0, ...reports.map((r) => r.signatures)]),
    disputed: !!b.disputed || reports.some((r) => r.status === "disputed" || (r.status === "city_complete" && r.stillBrokenVerifications > 0)),
    stillBroken: max(reports.map((r) => r.stillBrokenVerifications)),
  };
}

/**
 * Prediction input for a block, optionally with the quantities edited on the work order: the
 * size follows the edited main quantity (sq yd of overlay, patches, ADA ramps).
 */
export function predictionInputFor(b: Block, quantities?: Partial<Record<UnitKey, number>>): PredictionInput {
  const base = inputForBlock(b);
  if (!quantities) return base;
  const q = quantities;
  switch (b.draft.treatment) {
    case "resurface":
      return q.overlay != null ? { ...base, size: Math.max(1, q.overlay) } : base;
    case "patch":
      return q.patch != null ? { ...base, size: Math.max(1, q.patch) * SQYD_PER_PATCH } : base;
    case "ramps":
      return q.ada != null ? { ...base, size: Math.max(1, q.ada) * SQFT_PER_RAMP } : base;
    // The other types: the same mapping as inputForBlock, on the edited quantities.
    case "lights":
    case "trees":
    case "sidewalk":
      return { ...base, size: inputForBlock({ ...b, draft: { ...b.draft, quantities: { ...b.draft.quantities, ...q } } }).size };
  }
}

/** Score order: urgency score, then the longer wait, then id (stable). */
function byUrgency(a: Omit<Project, "rank">, b: Omit<Project, "rank">) {
  return b.urgency.score - a.urgency.score || b.input.daysWaiting - a.input.daysWaiting || a.id.localeCompare(b.id, "en-US");
}

/**
 * The ranked queue. `markers` are the live reports (for their block), `inputs` their priority
 * facts (priorityInputsFor), `types` an optional type filter (empty = every type).
 */
export function buildQueue(opts: {
  blocks: Block[];
  markers: Pick<DemoMarker, "id" | "lat" | "lng">[];
  inputs: PriorityInput[];
  weights: Weights;
  history?: CompletedRepair[] | undefined;
  types?: RepairType[] | undefined;
}): Project[] {
  const where = new Map(opts.markers.map((m) => [m.id, blockIdOf(m, opts.blocks)]));
  const byBlock = new Map<string, PriorityInput[]>();
  for (const r of opts.inputs) {
    const id = where.get(r.id);
    if (id) byBlock.set(id, [...(byBlock.get(id) ?? []), r]);
  }
  return opts.blocks
    .filter((b) => totalReports(b) > 0)
    .map((b) => {
      const input = projectUrgencyInput(b, byBlock.get(b.id) ?? []);
      const pIn = inputForBlock(b);
      return {
        id: b.id,
        block: b,
        type: pIn.type,
        input,
        urgency: scoreUrgency(input, opts.weights),
        prediction: opts.history ? predictRepair(pIn, opts.history) : predictRepair(pIn),
      };
    })
    .filter((p) => !opts.types?.length || opts.types.includes(p.type))
    .sort(byUrgency)
    .map((p, i) => ({ ...p, rank: i + 1 }));
}

/** "AI auto-select urgent": every project scoring ≥ 70 that isn't selected yet, in rank order. */
export function autoSelectIds(projects: Project[], selected: Set<string>): string[] {
  return projects.filter((p) => p.urgency.score >= URGENT_SCORE && !selected.has(p.id)).map((p) => p.id);
}

export type SelectionSummary = {
  count: number;
  /** Σ predicted cost (costMid) of the selected projects, dollars. */
  cost: number;
  /** Σ predicted days on site (crew-days). */
  crewDays: number;
  petitionsCovered: number;
  petitionsTotal: number;
};

/** Totals for the selected projects. `costOf` lets saved plan amounts win over the live prediction. */
export function selectionSummary(projects: Project[], selected: Set<string>, costOf?: (p: Project) => number): SelectionSummary {
  const sel = projects.filter((p) => selected.has(p.id));
  const petitions = projects.filter((p) => p.input.signatures > 0);
  return {
    count: sel.length,
    cost: sel.reduce((s, p) => s + (costOf ? costOf(p) : p.prediction.costMid), 0),
    crewDays: sel.reduce((s, p) => s + p.prediction.daysOnSite, 0),
    petitionsCovered: petitions.filter((p) => selected.has(p.id)).length,
    petitionsTotal: petitions.length,
  };
}

const num = (x: number) => x.toLocaleString("en-US");
const plural = (x: number, one: string, many: string) => `${num(x)} ${x === 1 ? one : many}`;

/**
 * "Why the AI ranked these first": three sentences COMPUTED from the data (never generated by AI):
 * the top project's biggest reason, how many neighbor petitions the selection covers, and how many
 * safety-risk locations are in the top 10.
 */
export function whySentences(projects: Project[], selected: Set<string>): [string, string, string] {
  const top = projects[0];
  const reason = top ? chipReason(top.urgency) : undefined;
  const first = top
    ? `${top.block.label ?? top.block.name} ranks first with ${num(top.urgency.score)} of 100 points${reason ? `, mainly because ${becauseClause(reason)}` : ""}.`
    : "No open repair projects to rank.";
  const s = selectionSummary(projects, selected);
  const second =
    s.petitionsTotal === 0
      ? "No neighbor petitions are open right now."
      : s.count === 0
        ? `Nothing is selected yet, so 0 of ${plural(s.petitionsTotal, "neighbor petition", "neighbor petitions")} are covered.`
        : `The ${plural(s.count, "selected project covers", "selected projects cover")} ${num(s.petitionsCovered)} of ${plural(s.petitionsTotal, "neighbor petition", "neighbor petitions")}.`;
  const top10 = projects.slice(0, 10);
  const risky = top10.filter((p) => isSafetyRisk(p.input)).length;
  const third = `${num(risky)} of the top ${num(top10.length)} are safety-risk locations (school zone, bike lane, dark crosswalk or a high AI safety score).`;
  return [first, second, third];
}

function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * "Why is this urgent?" for a repair project: the priority-brief input built from the 6 urgency
 * components and their points (plus the rank). `hash` changes when any fact, point or the rank
 * changes, so the saved sentence is reused until then. Pure, no AI call.
 */
export function projectBriefInput(p: Project, total: number): PriorityBriefInput {
  const u = p.urgency;
  const chip = chipReason(u);
  const reasons = [...(chip ? [chip] : []), ...u.reasons.filter((r) => r !== chip)];
  const components = COMPONENTS.map((c) => {
    const reason = u.reasons.find((r) => r.component === c);
    return {
      component: c,
      label: COMPONENT_META[c].label,
      points: u.points[c],
      max: Math.round(u.max[c] * 10) / 10,
      detail: reason ? (reason.detail || reason.text) : "None",
    };
  });
  const i = p.input;
  const hash = fnv(
    JSON.stringify([
      p.id,
      i.severity,
      i.reports,
      Math.floor(i.daysWaiting),
      i.places.map((x) => x.id),
      i.bikeLane,
      i.darkCrosswalk,
      i.safetyScore != null ? Math.round(i.safetyScore * 100) : null,
      i.signatures,
      i.disputed,
      i.stillBroken,
      components.map((c) => c.points),
      p.rank,
      total,
    ]),
  );
  return {
    report_id: p.id,
    kind: "project",
    hash,
    title: p.block.label ?? p.block.name,
    address: p.block.name,
    score: u.score,
    urgent: u.urgent,
    urgent_rules: u.urgent ? [`Score ${URGENT_SCORE} or more`] : [],
    reasons: reasons.map((r) => ({ component: r.component, points: r.points, text: r.text, source: r.sourceLabel })),
    components,
    rank: p.rank,
    total,
  };
}
