/**
 * City Report (Government Console → "City Report" tab). Pure aggregations over the completed-repair
 * history (src/lib/repair-history.ts). Every number on the tab and everything sent to the AI summary
 * comes from here; raw records never leave the browser.
 *
 * A repair belongs to the year it was completed (completedOn).
 */
import { REPAIR_TYPE_LABEL, type CompletedRepair, type RepairType } from "./repair-history";

export const REPORT_YEARS = [2024, 2025, 2026] as const;
export type ReportYear = (typeof REPORT_YEARS)[number];
/** The newest year: still running (the history ends Nov 2026), so it reads "year to date". */
export const LATEST_YEAR: ReportYear = REPORT_YEARS[REPORT_YEARS.length - 1]!;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const TYPES = Object.keys(REPAIR_TYPE_LABEL) as RepairType[];
const DAY_MS = 86_400_000;

/** A place counts as a repeat location at this many repairs within the two-year window. */
export const REPEAT_MIN = 3;

export type KpiSummary = {
  repairs: number;
  totalSpent: number;
  /** Mean days on site (actualDays). */
  avgDaysOnSite: number | null;
  /** Mean days from the resident's report to the residents' verified fix (verified repairs only). */
  avgDaysToVerified: number | null;
  /** 0..1 share of repairs residents verified as fixed. */
  verifiedShare: number | null;
};

export type MonthRow = { month: number; label: string; spent: number; repairs: number };
export type TypeRow = { type: RepairType; label: string; spent: number; repairs: number; avgDaysOnSite: number | null };
export type AreaRow = {
  areaId: string;
  location: string;
  lat: number;
  lng: number;
  repairs: number;
  spent: number;
};
export type RepeatRow = AreaRow & {
  /** Repairs in the two-year window (previous + selected year). */
  types: RepairType[];
  firstOn: string;
  lastOn: string;
};

export type CityReportStats = {
  year: number;
  /**
   * Last day the report covers (ISO): `through` when given (today, for the running year), else the
   * latest completion date in the year; null when the year has no repairs and no `through`.
   */
  throughDate: string | null;
  /** Repairs in the year marked completed in this demo ("Mark completed", origin "demo"). */
  demoRepairs: number;
  kpis: KpiSummary;
  /** Same KPIs for the year before, when the history has it. */
  previous: KpiSummary | null;
  monthly: MonthRow[];
  byType: TypeRow[];
  /** Areas with the most repairs (ties: higher spend first), at most 10. */
  topAreas: AreaRow[];
  /** All areas with a repair this year (for the map heat layer). */
  areas: AreaRow[];
  repeatLocations: RepeatRow[];
};

const yearOf = (iso: string) => Number(iso.slice(0, 4));
const monthOf = (iso: string) => Number(iso.slice(5, 7)) - 1;
const dayDiff = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function repairsInYear(history: CompletedRepair[], year: number) {
  return history.filter((r) => yearOf(r.completedOn) === year);
}

export function kpis(repairs: CompletedRepair[]): KpiSummary {
  const verified = repairs.filter((r) => r.verifiedByResidents);
  const toVerified = verified
    .filter((r) => r.verifiedOn)
    .map((r) => dayDiff(r.reportedOn, r.verifiedOn!))
    .filter((d) => d >= 0);
  return {
    repairs: repairs.length,
    totalSpent: repairs.reduce((s, r) => s + r.actualCost, 0),
    avgDaysOnSite: mean(repairs.map((r) => r.actualDays)),
    avgDaysToVerified: mean(toVerified),
    verifiedShare: repairs.length ? verified.length / repairs.length : null,
  };
}

export function monthly(repairs: CompletedRepair[]): MonthRow[] {
  const rows = MONTHS.map((label, month) => ({ month, label, spent: 0, repairs: 0 }));
  for (const r of repairs) {
    const row = rows[monthOf(r.completedOn)];
    if (!row) continue;
    row.spent += r.actualCost;
    row.repairs += 1;
  }
  return rows;
}

/** One row per repair type, highest spend first; types with no repairs are kept at the end. */
export function byType(repairs: CompletedRepair[]): TypeRow[] {
  return TYPES.map((type) => {
    const of = repairs.filter((r) => r.type === type);
    return {
      type,
      label: REPAIR_TYPE_LABEL[type],
      spent: of.reduce((s, r) => s + r.actualCost, 0),
      repairs: of.length,
      avgDaysOnSite: mean(of.map((r) => r.actualDays)),
    };
  }).sort((a, b) => b.spent - a.spent || b.repairs - a.repairs);
}

function mostCommon(xs: string[]): string {
  const counts = new Map<string, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  let best = xs[0] ?? "";
  let n = 0;
  for (const [x, c] of counts) if (c > n) [best, n] = [x, c];
  return best;
}

function groupAreas(repairs: CompletedRepair[]): Map<string, CompletedRepair[]> {
  const m = new Map<string, CompletedRepair[]>();
  for (const r of repairs) {
    const list = m.get(r.areaId);
    if (list) list.push(r);
    else m.set(r.areaId, [r]);
  }
  return m;
}

function areaRow(areaId: string, list: CompletedRepair[]): AreaRow {
  return {
    areaId,
    location: mostCommon(list.map((r) => r.location)),
    lat: mean(list.map((r) => r.lat)) ?? 0,
    lng: mean(list.map((r) => r.lng)) ?? 0,
    repairs: list.length,
    spent: list.reduce((s, r) => s + r.actualCost, 0),
  };
}

const byRepairsThenSpend = (a: AreaRow, b: AreaRow) =>
  b.repairs - a.repairs || b.spent - a.spent || a.location.localeCompare(b.location, "en-US");

export function areas(repairs: CompletedRepair[]): AreaRow[] {
  return [...groupAreas(repairs)].map(([id, list]) => areaRow(id, list)).sort(byRepairsThenSpend);
}

/**
 * Places repaired REPEAT_MIN+ times in two years (the selected year and the one before), that had
 * at least one repair in the selected year.
 */
export function repeatLocations(history: CompletedRepair[], year: number): RepeatRow[] {
  const window = history.filter((r) => {
    const y = yearOf(r.completedOn);
    return y === year || y === year - 1;
  });
  const out: RepeatRow[] = [];
  for (const [id, list] of groupAreas(window)) {
    if (list.length < REPEAT_MIN || !list.some((r) => yearOf(r.completedOn) === year)) continue;
    const dates = list.map((r) => r.completedOn).sort();
    out.push({
      ...areaRow(id, list),
      types: TYPES.filter((t) => list.some((r) => r.type === t)),
      firstOn: dates[0]!,
      lastOn: dates[dates.length - 1]!,
    });
  }
  return out.sort(byRepairsThenSpend);
}

/** Today's date on the Chicago calendar (ISO yyyy-mm-dd), whatever the device's time zone. */
export function chicagoTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * Every figure for one year. `through` (ISO, inclusive) cuts the year off at that day: pass today
 * for the running year so the "Jan 1 to <today>" label and every total cover the same repairs.
 * The repeat-location window is cut off the same way.
 */
export function cityReportStats(history: CompletedRepair[], year: number, through?: string): CityReportStats {
  const upTo = through ? history.filter((r) => r.completedOn <= through) : history;
  const these = repairsInYear(upTo, year);
  const prev = repairsInYear(history, year - 1);
  const all = areas(these);
  return {
    year,
    throughDate: through ?? (these.length ? these.map((r) => r.completedOn).sort().at(-1)! : null),
    demoRepairs: these.filter((r) => r.origin === "demo").length,
    kpis: kpis(these),
    previous: prev.length ? kpis(prev) : null,
    monthly: monthly(these),
    byType: byType(these),
    topAreas: all.slice(0, 10),
    areas: all,
    repeatLocations: repeatLocations(upTo, year),
  };
}

/* ---------- What the AI summary sees (aggregates only, rounded) ---------- */

const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

export type CityReportAiInput = {
  year: number;
  year_to_date: boolean;
  through: string | null;
  totals: { repairs: number; spent_usd: number; avg_days_on_site: number | null; avg_days_report_to_verified: number | null; verified_by_residents_pct: number | null };
  previous_year: CityReportAiInput["totals"] | null;
  by_type: { type: string; repairs: number; spent_usd: number; avg_days_on_site: number | null; prev_avg_days_on_site: number | null }[];
  monthly_spend_usd: { month: string; spent_usd: number; repairs: number }[];
  most_repaired_areas: { place: string; repairs: number; spent_usd: number }[];
  repeat_locations: { place: string; repairs_in_2_years: number; types: string[] }[];
  /** All repeat locations (the list above is the top 8). */
  repeat_location_count: number;
};

const totalsFor = (k: KpiSummary): CityReportAiInput["totals"] => ({
  repairs: k.repairs,
  spent_usd: Math.round(k.totalSpent),
  avg_days_on_site: r1(k.avgDaysOnSite),
  avg_days_report_to_verified: r1(k.avgDaysToVerified),
  verified_by_residents_pct: k.verifiedShare === null ? null : Math.round(k.verifiedShare * 100),
});

export function aiInputFor(stats: CityReportStats, history: CompletedRepair[], yearToDate: boolean): CityReportAiInput {
  const prevTypes = byType(repairsInYear(history, stats.year - 1));
  return {
    year: stats.year,
    year_to_date: yearToDate,
    through: stats.throughDate,
    totals: totalsFor(stats.kpis),
    previous_year: stats.previous ? totalsFor(stats.previous) : null,
    by_type: stats.byType.map((t) => ({
      type: t.label,
      repairs: t.repairs,
      spent_usd: Math.round(t.spent),
      avg_days_on_site: r1(t.avgDaysOnSite),
      prev_avg_days_on_site: r1(prevTypes.find((p) => p.type === t.type)?.avgDaysOnSite ?? null),
    })),
    monthly_spend_usd: stats.monthly.map((m) => ({ month: m.label, spent_usd: Math.round(m.spent), repairs: m.repairs })),
    most_repaired_areas: stats.topAreas.slice(0, 5).map((a) => ({ place: a.location, repairs: a.repairs, spent_usd: Math.round(a.spent) })),
    repeat_locations: stats.repeatLocations.slice(0, 8).map((a) => ({
      place: a.location,
      repairs_in_2_years: a.repairs,
      types: a.types.map((t) => REPAIR_TYPE_LABEL[t]),
    })),
    repeat_location_count: stats.repeatLocations.length,
  };
}

/** Stable short hash of the AI input: a saved summary is reused while this stays the same. */
export function statsHash(input: CityReportAiInput): string {
  const s = JSON.stringify(input);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/* ---------- Formatting (en-US, always) ---------- */

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const NUM = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export const fmtUsd = (n: number) => USD.format(Math.round(n));
/** $4.55M / $412K / $8,400 */
export function fmtUsdCompact(n: number) {
  const f = (x: number, d: number) => x.toLocaleString("en-US", { maximumFractionDigits: d });
  if (Math.abs(n) >= 1_000_000) return `$${f(n / 1_000_000, 2)}M`;
  if (Math.abs(n) >= 10_000) return `$${f(Math.round(n / 1_000), 0)}K`;
  return USD.format(Math.round(n));
}
export const fmtNum = (n: number) => NUM.format(n);
export const fmtDays = (n: number | null) => (n === null ? "–" : `${NUM.format(Math.round(n * 10) / 10)} days`);
export const fmtPct = (share: number | null) => (share === null ? "–" : `${Math.round(share * 100)}%`);
export function fmtDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
