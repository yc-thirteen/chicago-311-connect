/**
 * Deterministic generator for the Simulated repair history (~400 completed City repairs,
 * Jan 2024 – Nov 2026). Same seed → same rows, byte for byte: a seeded PRNG (mulberry32), no
 * Math.random, no Date.now. docs/sql/009_repair_history.sql is generated from this same function,
 * so the app and the database agree.
 *
 * The story the numbers tell (all Simulated):
 *  - Unit costs match src/lib/blocks.ts: resurfacing ≈ $57 per sq yd all-in (2 in. mill and
 *    overlay at $42 plus markings, ADA ramps and contingency), patching ≈ $42 per sq yd
 *    (one "patch" block ≈ 50 sq yd ≈ $2,100), streetlights ≈ $3,600 per light, trees ≈ $1,300
 *    per tree, sidewalks ≈ $18 per sq ft.
 *  - Winter (Dec–Mar) road jobs cost ~15% more and take ~50% longer on site.
 *  - Prediction error shrinks as jobs accumulate: ~28% mean absolute cost error in early 2024 to
 *    ~9% by late 2026 (time error a little higher), with quarter-to-quarter noise. Early
 *    predictions also run low (actual > predicted), a bias that fades.
 *  - Some places repeat (the hero block S Woodlawn Ave, 58th–59th was patched 4 times since 2024).
 */
import { BLOCKS } from "./blocks";
import type { CompletedRepair, RepairType } from "./repair-history";

export const SEED = 311;
export const SEED_JOBS = 400;
/** History window: first and last possible completion date (inclusive, Chicago calendar). */
export const SEED_START = "2024-01-02";
export const SEED_END = "2026-11-12";

export const SIZE_UNIT: Record<RepairType, string> = {
  road: "sq yd",
  streetlights: "lights",
  trees: "trees",
  sidewalks: "sq ft",
};

/** One "patch" line item in blocks.ts ≈ 50 sq yd of pavement ($2,100 at $42/sq yd). */
export const SQYD_PER_PATCH = 50;
/** One ADA corner ramp ≈ 350 sq ft of sidewalk-equivalent work ($6,000 + contingency). */
export const SQFT_PER_RAMP = 350;

// ---------------------------------------------------------------------------
// PRNG
// ---------------------------------------------------------------------------

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;
const between = (r: Rng, lo: number, hi: number) => lo + (hi - lo) * r();
const int = (r: Rng, lo: number, hi: number) => Math.floor(between(r, lo, hi + 1));
const logUniform = (r: Rng, lo: number, hi: number) =>
  Math.exp(between(r, Math.log(lo), Math.log(hi)));
/** Standard normal (Box–Muller). */
function normal(r: Rng) {
  const u = Math.max(r(), 1e-9);
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function pick<T>(r: Rng, items: readonly T[], weights?: readonly number[]): T {
  if (!weights) return items[Math.floor(r() * items.length)]!;
  const total = weights.reduce((s, w) => s + w, 0);
  let x = r() * total;
  for (let i = 0; i < items.length; i++) {
    x -= weights[i]!;
    if (x <= 0) return items[i]!;
  }
  return items[items.length - 1]!;
}

// ---------------------------------------------------------------------------
// Dates (UTC day arithmetic on ISO dates; no time zones involved)
// ---------------------------------------------------------------------------

const DAY = 86_400_000;
export const toDay = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);
export const fromDay = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);
const weekday = (d: number) => new Date(d * DAY).getUTCDay(); // 0 Sun … 6 Sat
const monthOf = (d: number) => new Date(d * DAY).getUTCMonth() + 1;

/** Working days (Mon–Fri) from start to end, both inclusive. */
export function workingDaysBetween(startIso: string, endIso: string): number {
  const a = toDay(startIso);
  const b = toDay(endIso);
  let n = 0;
  for (let d = a; d <= b; d++) if (weekday(d) !== 0 && weekday(d) !== 6) n++;
  return Math.max(1, n);
}
/** The date `n` working days before `endDay` counting endDay as day 1. */
function backWorkingDays(endDay: number, n: number) {
  let d = endDay;
  let left = n - 1;
  while (left > 0) {
    d--;
    if (weekday(d) !== 0 && weekday(d) !== 6) left--;
  }
  return d;
}
const toWeekday = (d: number) => (weekday(d) === 6 ? d - 1 : weekday(d) === 0 ? d + 1 : d);

// ---------------------------------------------------------------------------
// Places: Hyde Park / Kenwood / Woodlawn street segments
// ---------------------------------------------------------------------------

type Area = { id: string; location: string; lat: number; lng: number; weight: number };

/** Latitude of a numbered east-west street (55th St ≈ 41.7951; one numbered block ≈ 0.00182°). */
const streetLat = (n: number) => 41.7951 + (55 - n) * 0.00182;
const AVENUES: { name: string; lng: number; from: number; to: number }[] = [
  { name: "S Cottage Grove Ave", lng: -87.6066, from: 51, to: 63 },
  { name: "S Drexel Ave", lng: -87.604, from: 51, to: 63 },
  { name: "S Ingleside Ave", lng: -87.6027, from: 53, to: 63 },
  { name: "S Ellis Ave", lng: -87.6013, from: 51, to: 63 },
  { name: "S Greenwood Ave", lng: -87.5996, from: 51, to: 59 },
  { name: "S University Ave", lng: -87.598, from: 51, to: 63 },
  { name: "S Woodlawn Ave", lng: -87.5964, from: 51, to: 63 },
  { name: "S Kimbark Ave", lng: -87.5948, from: 51, to: 63 },
  { name: "S Kenwood Ave", lng: -87.5932, from: 51, to: 63 },
  { name: "S Dorchester Ave", lng: -87.5916, from: 51, to: 63 },
  { name: "S Blackstone Ave", lng: -87.5902, from: 51, to: 63 },
  { name: "S Harper Ave", lng: -87.5888, from: 51, to: 59 },
  { name: "S Stony Island Ave", lng: -87.5865, from: 56, to: 63 },
  { name: "S Cornell Ave", lng: -87.5838, from: 51, to: 56 },
];
const ord = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
const CROSS: { n: number; name: string }[] = [51, 53, 55, 57, 59, 61, 63].map((n) => ({
  n,
  name: `E ${ord(n)} St`,
}));

/**
 * The console blocks the history was generated with. Frozen so that adding console projects later
 * (src/lib/blocks.ts) never reshuffles the seeded history or docs/sql/009_repair_history.sql.
 */
export const SEED_BLOCK_IDS: readonly string[] = [
  "b-woodlawn-5800",
  "b-ellis-5500",
  "b-dorchester-5600",
  "b-53rd-1500",
  "b-university-5900",
  "b-lakepark-5500",
  "b-55th-ellis-woodlawn",
  "b-kimbark-5400",
  "b-53rd-kimbark-dorchester",
  "b-blackstone-5600",
  "b-59th-ellis-university",
  "b-stony-5600",
];

function buildAreas(r: Rng): Area[] {
  const areas: Area[] = [];
  const seedBlocks = SEED_BLOCK_IDS.map((id) => BLOCKS.find((b) => b.id === id)).filter((b) => b !== undefined);
  const blockIds = new Set(SEED_BLOCK_IDS);
  // The console's demo blocks first, with heavier weights (they are the "worst" streets).
  for (const b of seedBlocks) {
    const [w, s, e, n] = b.bbox;
    areas.push({
      id: b.id,
      location: b.label ?? b.name,
      lat: +((s + n) / 2).toFixed(5),
      lng: +((w + e) / 2).toFixed(5),
      weight: 3,
    });
  }
  for (const av of AVENUES) {
    for (let n = av.from; n < av.to; n++) {
      const slug = av.name
        .replace(/^S /, "")
        .replace(/ (Ave|Blvd)$/, "")
        .toLowerCase()
        .replace(/\s+/g, "-");
      const id = `seg-${slug}-${n}00`;
      if (blockIds.has(`b-${slug}-${n}00`)) continue; // already a demo block
      areas.push({
        id,
        location: `${av.name}, ${ord(n)}–${ord(n + 1)}`,
        lat: +((streetLat(n) + streetLat(n + 1)) / 2).toFixed(5),
        lng: av.lng,
        // A few hot spots repeat often (heavy traffic, old base); most segments rarely.
        weight: r() < 0.12 ? 2.2 : r() < 0.5 ? 0.9 : 0.35,
      });
    }
  }
  for (const c of CROSS) {
    for (let i = 0; i < AVENUES.length - 1; i++) {
      const a = AVENUES[i]!;
      const b = AVENUES[i + 1]!;
      if (c.n < Math.max(a.from, b.from) || c.n > Math.min(a.to, b.to)) continue;
      if (r() < 0.45) continue; // not every short cross segment appears
      const short = (s: string) => s.replace(/^S /, "").replace(/ (Ave|Blvd)$/, "");
      areas.push({
        id: `seg-${c.n}-${short(a.name).toLowerCase().replace(/\s+/g, "-")}`,
        location: `${c.name}, ${short(a.name)}–${short(b.name)}`,
        lat: +streetLat(c.n).toFixed(5),
        lng: +((a.lng + b.lng) / 2).toFixed(5),
        weight: c.n === 53 || c.n === 55 || c.n === 63 ? 1.4 : 0.6, // retail corridors wear faster
      });
    }
  }
  return areas;
}

// ---------------------------------------------------------------------------
// Job models
// ---------------------------------------------------------------------------

const CREWS: Record<RepairType, string[]> = {
  road: [
    "CDOT Paving Crew 2",
    "CDOT Paving Crew 5",
    "CDOT Paving Crew 9",
    "CDOT Pothole Crew 14",
    "CDOT Pothole Crew 21",
  ],
  streetlights: ["CDOT Electrical Crew 3", "CDOT Electrical Crew 7", "CDOT Electrical Crew 11"],
  trees: ["Streets & San Forestry Crew 4", "Streets & San Forestry Crew 8"],
  sidewalks: ["CDOT Sidewalk Crew 1", "CDOT Sidewalk Crew 6"],
};

const isWinter = (m: number) => m === 12 || m <= 3;

/** Seasonal weight of a completion month for each type (road work peaks Apr–Oct). */
function seasonWeight(type: RepairType, m: number) {
  if (type === "road") return isWinter(m) ? 0.55 : 1.2;
  if (type === "sidewalks") return isWinter(m) ? 0.25 : 1.2;
  if (type === "trees") return m >= 11 || m <= 3 ? 1.2 : 0.9; // pruning season is winter
  return isWinter(m) ? 1.25 : 0.9; // streetlights fail more in the cold and the dark
}

type Shape = {
  size: number;
  quantities: Record<string, number>;
  /** Expected all-in cost before noise. */
  cost: number;
  /** Expected days on site before noise. */
  days: number;
  /** Working days from start to finish (permits, curing, return visits). */
  span: number;
};

function shapeJob(r: Rng, type: RepairType, m: number): Shape {
  const winter = isWinter(m);
  switch (type) {
    case "road": {
      // Winter is mostly patching (asphalt plants close); resurfacing happens in season.
      const resurface = r() < (winter ? 0.12 : 0.5);
      if (resurface) {
        const size = Math.round(logUniform(r, 1_200, 9_500) / 50) * 50;
        const blocks = Math.max(1, Math.round(size / 2_200));
        return {
          size,
          quantities: { overlay: size, markings: blocks, ada: r() < 0.7 ? blocks * 2 : 0 },
          cost: size * 57 * (winter ? 1.15 : 1),
          days: (1 + size / 900) * (winter ? 1.5 : 1),
          span: int(r, 12, 24) + (winter ? 4 : 0),
        };
      }
      const patches = pick(r, [1, 1, 1, 2, 2, 3]);
      const size = Math.round(patches * SQYD_PER_PATCH * between(r, 0.6, 1.5));
      return {
        size,
        quantities: { patch: patches },
        cost: size * 42 * (winter ? 1.15 : 1),
        days: (0.7 + size / 160) * (winter ? 1.5 : 1),
        span: int(r, 1, 4) + (winter ? 1 : 0),
      };
    }
    case "streetlights": {
      const size = pick(r, [1, 1, 1, 2, 2, 3, 4, 6, 8, 12]);
      return {
        size,
        quantities: { lights: size, poles: r() < 0.35 ? Math.max(1, Math.round(size / 3)) : 0 },
        cost: size * 3_600,
        days: 1 + size / 5,
        span: int(r, 3, 14),
      };
    }
    case "trees": {
      const size = pick(r, [1, 1, 1, 2, 2, 3, 4, 5, 8, 12]);
      return {
        size,
        quantities: { removals: Math.round(size * 0.4), plantings: size - Math.round(size * 0.4) },
        cost: size * 1_300,
        days: 1 + size / 6,
        span: int(r, 2, 10),
      };
    }
    case "sidewalks": {
      const ramps = r() < 0.35 ? pick(r, [1, 2, 2, 4]) : 0;
      const flags = Math.round(logUniform(r, 150, 2_400) / 25) * 25;
      const size = flags + ramps * SQFT_PER_RAMP;
      return {
        size,
        quantities: { sidewalk: flags, ada: ramps },
        cost: size * 18,
        days: 1 + size / 600,
        span: int(r, 5, 15),
      };
    }
  }
}

/** Mean absolute error targets: 0 at the start of 2024, 1 at the end of 2026. */
function errorTarget(t: number, kind: "cost" | "time") {
  return kind === "cost" ? 0.29 - 0.2 * t : 0.33 - 0.235 * t;
}

/**
 * The model's relative error for one job: e > 0 means it predicted low (actual > predicted).
 * Mean |e| ≈ target × the quarter's jitter; early on most misses are on the low side.
 */
function drawError(r: Rng, target: number, t: number, quarterJitter: number) {
  const magnitude = target * quarterJitter * (0.3 + 1.4 * r());
  const low = r() < 0.5 + 0.3 * (1 - t);
  return Math.min(0.6, magnitude) * (low ? 1 : -1);
}

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

const TYPES: RepairType[] = ["road", "streetlights", "trees", "sidewalks"];
const TYPE_WEIGHTS = [0.45, 0.22, 0.18, 0.15];

/**
 * Patching history that the console's copy already promises (blocks.ts rationale lines):
 * Woodlawn 5800 "Patched 4 times since 2024", Kimbark 5400 "3 times since 2024",
 * Ellis 5500 "twice since 2025".
 */
const PINNED_PATCHES: { areaId: string; completedOn: string }[] = [
  { areaId: "b-woodlawn-5800", completedOn: "2024-03-12" },
  { areaId: "b-woodlawn-5800", completedOn: "2024-11-19" },
  { areaId: "b-woodlawn-5800", completedOn: "2025-04-08" },
  { areaId: "b-woodlawn-5800", completedOn: "2026-10-28" },
  { areaId: "b-kimbark-5400", completedOn: "2024-06-04" },
  { areaId: "b-kimbark-5400", completedOn: "2025-02-18" },
  { areaId: "b-kimbark-5400", completedOn: "2026-03-10" },
  { areaId: "b-ellis-5500", completedOn: "2025-05-20" },
  { areaId: "b-ellis-5500", completedOn: "2026-01-27" },
];

const PINNED_AREAS = new Set(PINNED_PATCHES.map((p) => p.areaId));

/** ~400 completed repairs, oldest first. Pure: the same seed always returns the same rows. */
export function generateRepairHistory(seed = SEED, count = SEED_JOBS): CompletedRepair[] {
  const r = mulberry32(seed);
  const areas = buildAreas(r);
  const areaById = new Map(areas.map((a) => [a.id, a]));
  const startDay = toDay(SEED_START);
  const endDay = toDay(SEED_END);
  const horizon = toDay("2026-12-31") - startDay;

  // Per-quarter jitter so the accuracy curve is plausibly noisy, not a ruler line.
  const jitter = new Map<string, { cost: number; time: number }>();
  const qKey = (d: number) => `${fromDay(d).slice(0, 4)}Q${Math.floor((monthOf(d) - 1) / 3) + 1}`;
  const jitterFor = (d: number) => {
    const k = qKey(d);
    if (!jitter.has(k)) jitter.set(k, { cost: 1 + 0.07 * normal(r), time: 1 + 0.08 * normal(r) });
    return jitter.get(k)!;
  };

  type Draft = { type: RepairType; day: number; area: Area; forcePatch?: boolean };
  const drafts: Draft[] = PINNED_PATCHES.map((p) => ({
    type: "road" as const,
    day: toDay(p.completedOn),
    area: areaById.get(p.areaId)!,
    forcePatch: true,
  }));
  const areaWeights = areas.map((a) => a.weight);
  while (drafts.length < count) {
    const type = pick(r, TYPES, TYPE_WEIGHTS);
    const day = toWeekday(int(r, startDay, endDay));
    if (day > endDay || day < startDay) continue;
    // Seasonality by rejection: fewer sidewalk jobs in January, more streetlight jobs.
    if (r() * 1.25 > seasonWeight(type, monthOf(day))) continue;
    const area = pick(r, areas, areaWeights);
    // Pinned blocks keep exactly the patch history their copy promises.
    if (type === "road" && PINNED_AREAS.has(area.id)) continue;
    // The console's demo blocks are still waiting for resurfacing: only patches there.
    drafts.push({ type, day, area, forcePatch: type === "road" && area.id.startsWith("b-") });
  }

  const rows = drafts.map((d): Omit<CompletedRepair, "id"> => {
    const m = monthOf(d.day);
    let shape = shapeJob(r, d.type, m);
    if (d.forcePatch && !("patch" in shape.quantities)) {
      // Re-draw until it is a patch job (deterministic: same r stream every run).
      for (let i = 0; i < 20 && !("patch" in shape.quantities); i++) shape = shapeJob(r, "road", m);
    }
    const t = (d.day - startDay) / horizon;
    const q = jitterFor(d.day);

    // Actual outcomes: the expected values with real-world noise.
    const actualCost = Math.max(
      400,
      Math.round((shape.cost * Math.exp(0.1 * normal(r))) / 100) * 100,
    );
    const actualDays = Math.max(1, Math.round(shape.days * Math.exp(0.18 * normal(r))));
    // The model's predictions at the time: actual × (1 − e).
    const eCost = drawError(r, errorTarget(t, "cost"), t, q.cost);
    const eTime = drawError(r, errorTarget(t, "time"), t, q.time);
    const predictedCost = Math.max(300, Math.round((actualCost * (1 - eCost)) / 100) * 100);
    const predictedDays = Math.max(0.5, Math.round(actualDays * (1 - eTime) * 10) / 10);

    const completedDay = d.day;
    const span = Math.max(Math.ceil(actualDays), shape.span);
    const startedDay = backWorkingDays(completedDay, span);
    const reportedDay =
      startedDay - int(r, d.type === "road" ? 12 : 5, d.type === "trees" ? 150 : 110);

    // Residents verifying fixes with a photo grows as the app is used: ~15% (2024) → ~60% (2026).
    const verified = r() < 0.15 + 0.47 * t;
    const verifiedDay = completedDay + int(r, 1, 12);
    const area = d.area;
    return {
      type: d.type,
      location: area.location,
      areaId: area.id,
      lat: +(area.lat + between(r, -0.0004, 0.0004)).toFixed(5),
      lng: +(area.lng + between(r, -0.0002, 0.0002)).toFixed(5),
      crew: pick(r, CREWS[d.type]),
      size: shape.size,
      sizeUnit: SIZE_UNIT[d.type],
      quantities: Object.fromEntries(Object.entries(shape.quantities).filter(([, v]) => v > 0)),
      reportedOn: fromDay(reportedDay),
      startedOn: fromDay(startedDay),
      completedOn: fromDay(completedDay),
      predictedCost,
      actualCost,
      predictedDays,
      actualDays,
      verifiedByResidents: verified && verifiedDay <= endDay,
      verifiedOn: verified && verifiedDay <= endDay ? fromDay(verifiedDay) : undefined,
      origin: "seed",
    };
  });

  rows.sort((a, b) =>
    a.completedOn < b.completedOn
      ? -1
      : a.completedOn > b.completedOn
        ? 1
        : a.areaId.localeCompare(b.areaId),
  );
  return rows.map((row, i) => ({
    id: `rh-${row.completedOn.slice(0, 4)}-${String(i + 1).padStart(3, "0")}`,
    ...row,
  }));
}
