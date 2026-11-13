/**
 * Pure voice-report rules (no network): categories, expressway routing, street names,
 * keyword fallback classifier, duplicate search and the spoken confirmation templates.
 * Everything here is unit-tested in voice.test.ts.
 */
import type { Category } from "@/lib/demo-content";
import { distanceM } from "@/lib/geo";

export const VOICE_CATEGORIES: Category[] = [
  "pothole",
  "streetlight",
  "trash",
  "rodents",
  "graffiti",
  "sidewalk",
  "tree",
  "ice",
  "snow",
  "flooding",
];

/** What we call it out loud and on screen. Sentence case. */
export const SPOKEN_LABEL: Record<Category, string> = {
  pothole: "Pothole",
  streetlight: "Streetlight out",
  trash: "Dumped trash",
  rodents: "Rats",
  graffiti: "Graffiti",
  sidewalk: "Broken sidewalk",
  tree: "Fallen branch",
  ice: "Ice on the road",
  snow: "Snow on the road",
  flooding: "Flooding",
};

/** City department per category (voice reports have no photo, so this is rule-based). */
export const DEPARTMENT: Record<Category, string> = {
  pothole: "CDOT",
  streetlight: "CDOT",
  sidewalk: "CDOT",
  trash: "Streets and Sanitation",
  rodents: "Streets and Sanitation",
  graffiti: "Streets and Sanitation",
  tree: "Streets and Sanitation",
  ice: "Streets and Sanitation",
  snow: "Streets and Sanitation",
  flooding: "Water Management",
};

export const SR_TYPE: Partial<Record<Category, string>> = {
  pothole: "Pothole in Street Complaint",
  streetlight: "Street Light Out Complaint",
  trash: "Fly Dumping Complaint",
  rodents: "Rodent Baiting/Rat Complaint",
  graffiti: "Graffiti Removal Request",
  ice: "Ice and Snow Removal Request",
  snow: "Ice and Snow Removal Request",
  tree: "Tree Debris Clean-Up Request",
  flooding: "Water On Street Complaint",
};

/* ---------------- Expressway routing (SPEC §5.3) ---------------- */

const INTERSTATE = /\b(?:I|Interstate)[\s-]?(55|57|90|94|290)\b/i;
const NAMED: { re: RegExp; spoken: string }[] = [
  { re: /\bdan\s+ryan\b/i, spoken: "the Dan Ryan" },
  { re: /\bkennedy\b/i, spoken: "the Kennedy" },
  { re: /\beisenhower\b/i, spoken: "the Eisenhower" },
  { re: /\bstevenson\b/i, spoken: "the Stevenson" },
  { re: /\bbishop\s+ford\b/i, spoken: "the Bishop Ford" },
  { re: /\bedens\b/i, spoken: "the Edens" },
];
const HIGHWAY_WORD = /\b(expressway|expy|freeway|fwy|interstate|tollway)\b/i;

export type Expressway = { spoken: string };

/**
 * Is this road a state expressway? Checks OSM `ref` ("I 90;I 94") and the name
 * ("Dan Ryan Expressway"). Named roads need a highway word so "S Kennedy Ave" isn't IDOT.
 */
export function matchExpressway(road: { name?: string | null; ref?: string | null }): Expressway | null {
  const name = road.name ?? "";
  const ref = road.ref ?? "";
  for (const n of NAMED) {
    if (n.re.test(name) && (HIGHWAY_WORD.test(name) || INTERSTATE.test(ref))) return { spoken: n.spoken };
  }
  const m = INTERSTATE.exec(ref) ?? INTERSTATE.exec(name);
  if (m) return { spoken: `I-${m[1]}` };
  return null;
}

/* ---------------- Street names ---------------- */

const ABBREV: [RegExp, string][] = [
  [/\bEast\b/g, "E"],
  [/\bWest\b/g, "W"],
  [/\bNorth\b/g, "N"],
  [/\bSouth\b/g, "S"],
  [/\bStreet\b/g, "St"],
  [/\bAvenue\b/g, "Ave"],
  [/\bBoulevard\b/g, "Blvd"],
  [/\bDrive\b/g, "Dr"],
  [/\bRoad\b/g, "Rd"],
  [/\bParkway\b/g, "Pkwy"],
  [/\bPlace\b/g, "Pl"],
  [/\bCourt\b/g, "Ct"],
  [/\bExpressway\b/g, "Expy"],
];

/** "East 55th Street" → "E 55th St" (how Chicagoans say and read it). */
export function shortStreet(name: string) {
  let s = name.trim();
  for (const [re, to] of ABBREV) s = s.replace(re, to);
  return s.replace(/\s+/g, " ");
}

/* ---------------- Keyword fallback classifier ---------------- */

const KEYWORDS: [Category, RegExp][] = [
  ["ice", /\b(black ice|icy|ice|slick|slippery|frozen)\b/i],
  ["snow", /\b(snow|unplowed|plow|slush|drift)\b/i],
  ["flooding", /\b(flood|flooded|flooding|standing water|ponding|underwater|water on the road)\b/i],
  ["rodents", /\b(rats?|rodents?|mice|mouse)\b/i],
  ["streetlight", /\b(street ?lights?|lamp|light(s)? (is |are )?out|dark street|no lights?)\b/i],
  ["graffiti", /\b(graffiti|tagg(ed|ing)|spray ?paint)\b/i],
  ["trash", /\b(trash|garbage|mattress|dump(ed|ing)?|junk|couch|tires?|debris pile|litter)\b/i],
  ["tree", /\b(tree|branch|limb|fallen wood)\b/i],
  ["sidewalk", /\b(sidewalk|curb|trip(ping)? hazard|uneven pavement)\b/i],
  ["pothole", /\b(pot ?holes?|hole|crater|bump|pavement|asphalt)\b/i],
];
const URGENT = /\b(danger(ous)?|deep|huge|big|blown|blowout|flat tire|crash|accident|swerv|kids?|school|bike|cyclist|wheelchair|fell|injur|hit it)\b/i;

export type VoiceClassification = {
  category: Category;
  urgency: number;
  title: string;
  crew_note: string;
};

/** Used when the AI call fails or times out. The Shortcut is "report a road hazard", so default is pothole. */
export function fallbackClassify(text: string): VoiceClassification {
  const t = text.trim();
  const category = KEYWORDS.find(([, re]) => re.test(t))?.[0] ?? "pothole";
  const urgency = URGENT.test(t) ? 0.8 : category === "ice" || category === "flooding" ? 0.7 : 0.5;
  return {
    category,
    urgency,
    title: SPOKEN_LABEL[category],
    crew_note: t.slice(0, 160),
  };
}

/** 0–1 urgency → the 1–5 severity the reports table stores. */
export function urgencyToSeverity(u: number) {
  return Math.min(5, Math.max(1, Math.round(1 + Math.min(Math.max(u, 0), 1) * 4)));
}

/* ---------------- Duplicates ---------------- */

export type DupCandidate = { id: string; category: string; status: string; lat: number; lng: number; parent_id: string | null };

/** Nearest open report of the same category within `radiusM` (top-level reports only). */
export function findDuplicate<T extends DupCandidate>(
  candidates: T[],
  at: { lat: number; lng: number; category: string },
  radiusM: number,
): { report: T; distanceM: number } | null {
  let best: { report: T; distanceM: number } | null = null;
  for (const c of candidates) {
    if (c.parent_id || c.category !== at.category || c.status === "verified_fixed") continue;
    const d = distanceM(c, at);
    if (d <= radiusM && (!best || d < best.distanceM)) best = { report: c, distanceM: d };
  }
  return best;
}

/** Small bbox around a point for the database prefilter (then exact haversine in code). */
export function bboxAround(lat: number, lng: number, radiusM: number) {
  const dLat = radiusM / 111_000;
  const dLng = radiusM / (111_000 * Math.cos((lat * Math.PI) / 180));
  return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng };
}

/** Rough Chicago box (matches the database insert policy). Outside it we skip dedupe. */
export function inChicago(lat: number, lng: number) {
  return lat >= 41.6 && lat <= 42.1 && lng >= -87.95 && lng <= -87.5;
}

/* ---------------- Spoken confirmation (a template, never AI) ---------------- */

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** Numbers in words up to ten, digits after (en-US). */
export function numberWord(n: number, capitalize = false) {
  const w = n >= 0 && n <= 10 ? WORDS[n]! : n.toLocaleString("en-US");
  return capitalize ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}

export type SpokenInput = {
  category: Category;
  street: string | null;
  expressway: Expressway | null;
  /** null = new report; otherwise the +1 path. */
  duplicate: null | { othersToday: number; othersTotal: number };
};

export function spokenLine({ category, street, expressway, duplicate }: SpokenInput) {
  const what = SPOKEN_LABEL[category];
  const where = street ? ` near ${street}` : "";
  if (expressway) {
    const base = `Got it. That's on ${expressway.spoken}, so it goes to the state, not 311.`;
    if (!duplicate || duplicate.othersToday === 0) return base;
    const n = duplicate.othersToday;
    return `${base} ${numberWord(n, true)} other ${n === 1 ? "driver" : "drivers"} reported this today.`;
  }
  if (!duplicate) return `Got it. ${what}${where}. Logged as a new report.`;
  if (duplicate.othersToday > 0) {
    const n = duplicate.othersToday;
    return `Got it. ${what}${where}. ${numberWord(n, true)} other ${n === 1 ? "person" : "people"} reported this today.`;
  }
  const n = duplicate.othersTotal;
  return `Got it. ${what}${where}. You joined ${numberWord(n)} ${n === 1 ? "neighbor" : "neighbors"} already on this.`;
}

/* ---------------- Shortcut token ---------------- */

/** Constant-time comparison of two secrets via their SHA-256 digests (same length, no early exit). */
export async function tokensMatch(given: string | null | undefined, expected: string) {
  if (!given) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}
