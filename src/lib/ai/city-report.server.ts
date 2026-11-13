/**
 * city-report (Government Console → City Report). Server only.
 *
 * One Sonnet call per year, on a staff click ("Write with Claude"), never on page load. The model
 * sees only the computed aggregates (CityReportAiInputSchema), never repair records. The result is
 * saved to city_reports (docs/sql/010_city_reports.sql) and reused while the numbers' hash is the
 * same; without the table the browser keeps it in localStorage. Timeout: DRAFT_TIMEOUT_MS (30 s,
 * same as the drafts: it's off the critical path, and the saved demo summary stays on screen while
 * it runs). Failure → the deterministic demo summary (source "fallback"). Every attempt is logged
 * to ai_calls by callClaude().
 */
import { callClaude, parseJsonText } from "./anthropic.server";
import { adminTable } from "./db.server";
import { CITY_REPORT_MODEL, DRAFT_TIMEOUT_MS, type AiCallInfo } from "./models";
import {
  CITY_REPORT_JSON_SCHEMA,
  CITY_REPORT_SYSTEM,
  CityReportOutputSchema,
  demoSummary,
  type CityReportRequest,
  type CityReportSummary,
} from "./city-report";

const CITY_ID = "chicago";

export type CityReportResponse = {
  year: number;
  /** "saved" = read from city_reports (no call); "none" = nothing saved yet (read mode). */
  source: "saved" | "ai" | "fallback" | "none";
  summary: CityReportSummary | null;
  hash: string | null;
  model: string | null;
  generatedAt: string | null;
  /** Saved to the shared table (false = the table isn't there; the browser keeps a copy). */
  stored: boolean;
  error: string | null;
  call: AiCallInfo | null;
};

type Row = { year: number; stats_hash: string; overview: string; recommendations: unknown; model: string | null; created_at: string };

async function loadSaved(year: number): Promise<Row | null> {
  const t = await adminTable("city_reports");
  if (!t) return null;
  try {
    const { data, error } = await t
      .select<Row[]>("year,stats_hash,overview,recommendations,model,created_at")
      .eq("city_id", CITY_ID)
      .eq("year", year)
      .maybeSingle();
    return error ? null : data;
  } catch {
    return null;
  }
}

function rowToSummary(row: Row): CityReportSummary | null {
  const parsed = CityReportOutputSchema.safeParse({ overview: row.overview, recommendations: row.recommendations });
  return parsed.success ? parsed.data : null;
}

export async function runCityReport(req: CityReportRequest): Promise<CityReportResponse> {
  const empty = { year: req.year, model: null, generatedAt: null, stored: false, error: null, call: null };
  const saved = await loadSaved(req.year);
  const savedSummary = saved ? rowToSummary(saved) : null;
  const fromSaved = (row: Row, s: CityReportSummary): CityReportResponse => ({
    ...empty,
    source: "saved",
    summary: s,
    hash: row.stats_hash,
    model: row.model,
    generatedAt: row.created_at,
    stored: true,
  });

  if (req.mode === "read") {
    return saved && savedSummary ? fromSaved(saved, savedSummary) : { ...empty, source: "none", summary: null, hash: null };
  }

  // Generate once per year: an existing summary for the same numbers is reused, no new call.
  if (saved && savedSummary && saved.stats_hash === req.hash) return fromSaved(saved, savedSummary);
  if (!req.input) return { ...empty, source: "none", summary: null, hash: null, error: "no input" };

  const res = await callClaude({
    fn: "city-report",
    reportId: `city-report:${req.year}`,
    model: CITY_REPORT_MODEL,
    maxTokens: 2000,
    effort: "low",
    timeoutMs: DRAFT_TIMEOUT_MS,
    schema: CITY_REPORT_JSON_SCHEMA,
    system: [{ type: "text", text: CITY_REPORT_SYSTEM, cache_control: { type: "ephemeral" } }],
    content: [{ type: "text", text: JSON.stringify(req.input) }],
  });

  const parsed = res.ok ? CityReportOutputSchema.safeParse(parseJsonText(res.text)) : null;
  if (!parsed?.success) {
    return {
      ...empty,
      source: "fallback",
      summary: demoSummary(req.input),
      hash: req.hash,
      error: res.ok ? "invalid output" : res.error,
      call: res.call,
    };
  }

  const generatedAt = new Date().toISOString();
  let stored = false;
  const t = await adminTable("city_reports");
  if (t) {
    try {
      const { error } = await t.upsert(
        {
          city_id: CITY_ID,
          year: req.year,
          stats_hash: req.hash,
          overview: parsed.data.overview,
          recommendations: parsed.data.recommendations,
          model: CITY_REPORT_MODEL,
          created_at: generatedAt,
          is_demo: true,
        },
        { onConflict: "city_id,year" },
      );
      stored = !error;
    } catch {
      // Table not applied yet: the browser keeps the summary in localStorage.
    }
  }

  return {
    year: req.year,
    source: "ai",
    summary: parsed.data,
    hash: req.hash,
    model: CITY_REPORT_MODEL,
    generatedAt,
    stored,
    error: null,
    call: res.call,
  };
}
