/**
 * The safety score contract (SPEC §7.8), computed by Jev (JEV_MODEL, the team's "Jev"). When a new
 * report is created, Jev answers one score question — "How much risk does this street problem pose
 * to people?" — over the report's non-personal facts. The answer becomes a 0–1 score that is saved
 * on the report and feeds the "safety" component of the urgency formula (src/lib/priority.ts); the
 * ranking itself stays a formula with no AI. Never called for a +1.
 *
 * Jev returns numbers, not text, so the short reason line is built here in code from the same
 * facts Jev read (never invented model text). Pure module: imported by the server function's
 * validator, so it must not import server-only code.
 */
import { z } from "zod";
import { placesNear, type NearPlace } from "@/lib/places";
import { safetyLevel } from "@/lib/priority";

export const SafetyInputSchema = z.object({
  /** uuid of an app-created report, or the demo_key (m1…) of a seeded one. */
  report_id: z.string().min(1).max(64),
});
export type SafetyInput = z.input<typeof SafetyInputSchema>;

export type SafetyLevel = ReturnType<typeof safetyLevel>;

/** The Jev question key and its ordered levels (level 0 = no risk … level 4 = immediate danger). */
export const SAFETY_QUESTION_KEY = "safety_risk";
export const SAFETY_CRITERIA = [
  "No risk to people: cosmetic or a nuisance",
  "Low risk: could cause a minor trip, a rough ride, or a small mess",
  "Moderate risk: could hurt someone or damage a vehicle in the coming weeks",
  "High risk: likely to hurt someone soon (people walking, on bikes, or driving)",
  "Immediate danger to people right now",
];
export const SAFETY_QUESTION = {
  type: "score" as const,
  instructions:
    "You help City of Chicago street repair staff triage 311 reports. How much risk does this street problem pose to people walking, on bikes, or in cars? Use only the facts given.",
  criteria: SAFETY_CRITERIA,
};

/** Report columns the safety score reads (never device ids, names, or contact details). */
export type SafetyFactsRow = {
  category: string;
  title: string | null;
  crew_note: string | null;
  severity: number | null;
  hazard_to: string | null;
  lat: number | null;
  lng: number | null;
  created_at: string | null;
  neighbors: number | null;
  on_arterial: boolean | null;
};

export type SafetyFacts = {
  category: string;
  /** Short description from the intake (AI title + crew note), scrubbed of contact details. */
  description: string | null;
  severity: number | null;
  hazardTo: "cars" | "bikes" | "pedestrians" | null;
  onMainRoad: boolean;
  places: NearPlace[];
  bikeLane: boolean;
  darkCrosswalk: boolean;
  daysOpen: number;
  neighbors: number;
};

const DAY_MS = 86_400_000;

export function safetyFacts(
  r: SafetyFactsRow,
  now = Date.now(),
  scrub: (s: string) => string = (s) => s,
): SafetyFacts {
  const hazardTo =
    r.hazard_to === "cars" || r.hazard_to === "bikes" || r.hazard_to === "pedestrians"
      ? r.hazard_to
      : null;
  const created = r.created_at ? Date.parse(r.created_at) : NaN;
  const desc = [r.title, r.crew_note].filter((s): s is string => !!s && !!s.trim()).join(". ");
  const sev =
    r.severity != null && Number.isFinite(Number(r.severity))
      ? Math.min(5, Math.max(1, Math.round(Number(r.severity))))
      : null;
  return {
    category: r.category,
    description: desc ? scrub(desc) || null : null,
    severity: sev,
    hazardTo,
    onMainRoad: !!r.on_arterial,
    places: r.lat != null && r.lng != null ? placesNear({ lat: r.lat, lng: r.lng }) : [],
    // Same definitions as the urgency formula (urgencyInputForReport in src/lib/priority.ts).
    bikeLane: hazardTo === "bikes",
    darkCrosswalk: r.category === "streetlight" && hazardTo === "pedestrians",
    daysOpen: Number.isFinite(created) ? Math.max(0, Math.floor((now - created) / DAY_MS)) : 0,
    neighbors: Math.max(1, Number(r.neighbors) || 1),
  };
}

const HAZARD_WORDS = {
  cars: "people driving",
  bikes: "people on bikes",
  pedestrians: "people walking",
} as const;

/** The `state` Jev reads: facts only, no address, coordinates, ids or people. */
export function safetyState(f: SafetyFacts): Record<string, unknown> {
  return {
    problem: f.category,
    description: f.description ?? "(none)",
    photo_severity_1_to_5: f.severity ?? "unknown",
    most_at_risk: f.hazardTo ? HAZARD_WORDS[f.hazardTo] : "unknown",
    on_main_road: f.onMainRoad,
    in_bike_lane: f.bikeLane,
    dark_crosswalk: f.darkCrosswalk,
    nearby_within_150_m: f.places.map(
      (p) => `${p.kind} (${Math.round(p.distanceM).toLocaleString("en-US")} m)`,
    ),
    days_open: f.daysOpen,
    neighbors_reporting: f.neighbors,
  };
}

const CATEGORY_WORD: Record<string, string> = {
  pothole: "Pothole",
  streetlight: "Streetlight out",
  trash: "Dumped trash",
  rodents: "Rats",
  graffiti: "Graffiti",
  sidewalk: "Broken sidewalk",
  tree: "Fallen branch",
  ice: "Ice",
  snow: "Snow",
  flooding: "Flooding",
};

/**
 * The short reason line shown with the score (≤ 3 facts, under ~10 words), built from the facts
 * Jev read, strongest first: "Bike lane, near a school, severity 4 of 5".
 */
export function safetyReason(f: SafetyFacts): string {
  const parts: string[] = [];
  if (f.darkCrosswalk) parts.push("dark crosswalk");
  else if (f.bikeLane) parts.push("bike lane");
  else if (f.hazardTo) parts.push(`risk to ${HAZARD_WORDS[f.hazardTo]}`);
  const school = f.places.find((p) => p.kind === "school");
  const place = school ?? f.places[0];
  if (place) parts.push(`near a ${place.kind}`);
  if (f.severity != null && f.severity >= 3) parts.push(`severity ${f.severity} of 5`);
  if (parts.length < 3 && f.onMainRoad) parts.push("main road");
  if (parts.length < 3 && f.neighbors >= 3)
    parts.push(`${f.neighbors.toLocaleString("en-US")} neighbors reported`);
  const text = parts.length
    ? parts.slice(0, 3).join(", ")
    : `${CATEGORY_WORD[f.category] ?? f.category}, no added risk nearby`;
  return (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 120);
}

/** 0–1 score → the console's level label (same thresholds as the urgency formula). */
export function safetyLevelFor(score: number | null): SafetyLevel | null {
  return score == null || !Number.isFinite(score) ? null : safetyLevel(score);
}
