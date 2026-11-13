/**
 * Device copy of the yearly AI summaries (Government Console → City Report). The shared copy lives
 * in the city_reports table (docs/sql/010_city_reports.sql) when it's applied; this keeps the
 * summary (and any staff edits) when it isn't. Browser-only: call from effects and handlers.
 */
import type { CityReportSummary } from "@/lib/ai/city-report";

const KEY = "fix311.cityReports.v1";

export type SavedSummary = {
  /** statsHash() of the aggregates Claude saw. */
  hash: string;
  summary: CityReportSummary;
  model: string | null;
  generatedAt: string | null;
  /** Staff edits (the AiChip then reads "Edited"). */
  edited?: CityReportSummary | null | undefined;
};

function readAll(): Record<string, SavedSummary> {
  try {
    return (JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Record<string, SavedSummary> | null) ?? {};
  } catch {
    return {};
  }
}

export function readSummary(year: number): SavedSummary | null {
  const s = readAll()[String(year)];
  return s && s.summary && Array.isArray(s.summary.recommendations) ? s : null;
}

export function writeSummary(year: number, s: SavedSummary) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [String(year)]: s }));
  } catch {
    // Storage full or blocked: the summary still shows for this visit.
  }
}
