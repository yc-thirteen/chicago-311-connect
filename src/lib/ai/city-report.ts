/**
 * city-report contract (Government Console → City Report): the yearly summary's input schema (the
 * computed aggregates from src/lib/city-report.ts, never raw repair records), the prompt, the JSON
 * output schema + validation, and the deterministic summary shown until Claude writes one.
 * Shared by server and client.
 */
import { z } from "zod";
import type { CityReportAiInput } from "@/lib/city-report";

const n = z.number().finite();
const nn = n.nullable();
const totals = z.object({
  repairs: n.int().min(0),
  spent_usd: n.min(0),
  avg_days_on_site: nn,
  avg_days_report_to_verified: nn,
  verified_by_residents_pct: nn,
});
const label = z.string().max(120);

export const CityReportAiInputSchema = z.object({
  year: n.int().min(2000).max(2100),
  year_to_date: z.boolean(),
  through: z.string().max(10).nullable(),
  totals,
  previous_year: totals.nullable(),
  by_type: z.array(z.object({ type: label, repairs: n.int().min(0), spent_usd: n.min(0), avg_days_on_site: nn, prev_avg_days_on_site: nn })).max(8),
  monthly_spend_usd: z.array(z.object({ month: z.string().max(3), spent_usd: n.min(0), repairs: n.int().min(0) })).max(12),
  most_repaired_areas: z.array(z.object({ place: label, repairs: n.int().min(0), spent_usd: n.min(0) })).max(10),
  repeat_locations: z.array(z.object({ place: label, repairs_in_2_years: n.int().min(0), types: z.array(label).max(4) })).max(10),
  repeat_location_count: n.int().min(0),
}) satisfies z.ZodType<CityReportAiInput>;

export const CityReportRequestSchema = z.object({
  /** "read" returns the saved summary (no AI call); "generate" writes one unless it's saved already. */
  mode: z.enum(["read", "generate"]),
  year: n.int().min(2000).max(2100),
  hash: z.string().min(1).max(32),
  input: CityReportAiInputSchema.nullable(),
});
export type CityReportRequest = z.input<typeof CityReportRequestSchema>;

export type CityReportSummary = { overview: string; recommendations: string[] };

export const CITY_REPORT_SYSTEM = `You write the yearly street repair summary for City of Chicago department staff.
You get only computed totals from the City's completed repair history (simulated demo data). Use only those numbers; never invent numbers, places, dates or causes.

Write:
- "overview": exactly 3 plain sentences: (1) where the money went (total and the biggest repair types), (2) where problems repeat (the repeat locations, or say none repeat), (3) what is getting faster or slower compared with the previous year (days on site, report to verified fix). If there is no previous year, describe the pace without comparing.
- "recommendations": exactly 3 one-sentence recommendations for next year, each tied to a number in the input (for example a permanent fix at a repeat location instead of patching).

Style: short sentences for busy staff, US English, dollars like "$1.2M" or "$412K", days with one decimal at most. If year_to_date is true, say "so far this year". Call the organization "the City". Never mention wards, aldermen or budgets left. No markdown, no lists inside strings.
Return only JSON matching the schema.`;

export const CITY_REPORT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["overview", "recommendations"],
  properties: {
    overview: { type: "string" },
    recommendations: { type: "array", items: { type: "string" } },
  },
};

const sentence = z
  .string()
  .trim()
  .min(12)
  .max(320)
  .refine((s) => !/\b(ward|alder(man|person|woman)s?)\b/i.test(s), "no ward language");

export const CityReportOutputSchema = z.object({
  overview: z.string().trim().min(60).max(1100).refine((s) => !/\b(ward|alder(man|person|woman)s?)\b/i.test(s), "no ward language"),
  recommendations: z.array(sentence).length(3),
});

/** Plain text for "Copy": overview, then the three recommendations. */
export function summaryText(year: number, s: CityReportSummary): string {
  return [`City Report ${year}`, "", s.overview, "", `Recommendations for ${year + 1}:`, ...s.recommendations.map((r, i) => `${i + 1}. ${r}`)].join("\n");
}

/* ---------- Saved demo summary (deterministic, from the same aggregates) ---------- */

/** $5.2M / $596K / $8,400 */
function usd(v: number) {
  const f = (x: number, d: number) => x.toLocaleString("en-US", { maximumFractionDigits: d });
  if (v >= 1_000_000) return `$${f(v / 1_000_000, 2)}M`;
  if (v >= 10_000) return `$${f(Math.round(v / 1_000), 0)}K`;
  return `$${f(Math.round(v), 0)}`;
}
const days = (v: number) => `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(v)} days`;
/** "Sidewalks" -> "sidewalk" (as in "sidewalk repairs"). */
const noun = (s: string) => s.toLowerCase().replace(/s$/, "");

/**
 * The summary shown until Claude writes one, and the fallback when the call fails. Built only from
 * the aggregates, so it always matches the charts. Tagged "Simulated" in the UI.
 */
export function demoSummary(input: CityReportAiInput): CityReportSummary {
  const t = input.totals;
  const next = input.year + 1;
  const when = input.year_to_date ? `So far in ${input.year}` : `In ${input.year}`;
  if (t.repairs === 0) {
    return {
      overview: `${when}, no completed repairs are on record yet. The charts fill in as crews close jobs and residents verify fixes.`,
      recommendations: [
        "Record actual cost and days on site for every completed job so next year's report has a baseline.",
        "Ask residents to verify each fix with a photo when the job closes.",
        "Track repairs by block so repeat locations show up early.",
      ],
    };
  }

  const types = [...input.by_type].filter((x) => x.repairs > 0).sort((a, b) => b.spent_usd - a.spent_usd);
  const top = types[0]!;
  const second = types[1];
  const share = t.spent_usd ? Math.round((top.spent_usd / t.spent_usd) * 100) : 0;
  const s1 =
    `${when}, the City spent ${usd(t.spent_usd)} on ${t.repairs.toLocaleString("en-US")} completed repairs; ` +
    `${noun(top.type)} repairs took the largest share at ${usd(top.spent_usd)} (${share}%)` +
    (second ? `, followed by ${noun(second.type)} repairs at ${usd(second.spent_usd)}.` : ".");

  const rep = input.repeat_locations[0];
  const repeats = input.repeat_location_count;
  const s2 = rep
    ? `${repeats} ${repeats === 1 ? "place was" : "places were"} repaired 3 or more times in two years, led by ${rep.place} with ${rep.repairs_in_2_years} repairs.`
    : `No place was repaired 3 or more times in two years; the busiest area was ${input.most_repaired_areas[0]?.place ?? "spread across the area"}.`;

  const prev = input.previous_year;
  const onSite = t.avg_days_on_site;
  let s3: string;
  if (onSite !== null && prev?.avg_days_on_site != null) {
    const faster = onSite < prev.avg_days_on_site;
    const same = Math.abs(onSite - prev.avg_days_on_site) < 0.05;
    s3 = same
      ? `Crews spent ${days(onSite)} on site on average, the same as ${input.year - 1}`
      : `Crews got ${faster ? "faster" : "slower"}: ${days(onSite)} on site on average, ${faster ? "down" : "up"} from ${days(prev.avg_days_on_site)} in ${input.year - 1}`;
  } else {
    s3 = onSite !== null ? `Crews spent ${days(onSite)} on site on average` : "Crews' time on site isn't recorded yet";
  }
  if (t.avg_days_report_to_verified !== null) {
    const pv = prev?.avg_days_report_to_verified;
    s3 +=
      pv != null && Math.abs(pv - t.avg_days_report_to_verified) >= 0.5
        ? `, and a report took ${days(t.avg_days_report_to_verified)} to become a verified fix (${pv > t.avg_days_report_to_verified ? "down" : "up"} from ${days(pv)}).`
        : `, and a report took ${days(t.avg_days_report_to_verified)} to become a verified fix.`;
  } else s3 += ".";

  const slowest = [...types].filter((x) => x.avg_days_on_site !== null).sort((a, b) => b.avg_days_on_site! - a.avg_days_on_site!)[0];
  const pct = t.verified_by_residents_pct;
  return {
    overview: [s1, s2, s3].join(" "),
    recommendations: [
      rep
        ? `Fund a permanent fix at ${rep.place} in ${next} instead of patching it again after ${rep.repairs_in_2_years} repairs in two years.`
        : `Keep tracking repairs by block in ${next} so any place needing a third repair gets a permanent fix.`,
      slowest
        ? `Bundle ${noun(slowest.type)} jobs by area to cut their ${dayAdj(slowest.avg_days_on_site!)} average on site, the longest of any type.`
        : `Record days on site for every job in ${next} to compare crew speed by type.`,
      pct !== null && pct < 70
        ? `Raise resident verification from ${pct}% by sending a verify request the day each job closes.`
        : `Keep resident verification at ${pct ?? 0}% or higher by sending a verify request the day each job closes.`,
    ],
  };
}

function dayAdj(v: number) {
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(v)}-day`;
}
