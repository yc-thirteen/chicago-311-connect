import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { useRepairHistory } from "@/lib/repair-history";
import {
  LATEST_YEAR,
  REPORT_YEARS,
  aiInputFor,
  chicagoTodayIso,
  cityReportStats,
  fmtDate,
  fmtDays,
  fmtUsd,
  fmtUsdCompact,
  repairsInYear,
  byType,
  statsHash,
  type ReportYear,
} from "@/lib/city-report";
import { cn } from "@/lib/utils";
import { AiSummary } from "./AiSummary";
import { AreasMap } from "./AreasMap";
import { AreasTable } from "./AreasTable";
import { KpiStrip } from "./KpiStrip";
import { MonthlySpendChart } from "./MonthlySpendChart";
import { PrintStyles } from "./PrintStyles";
import { RepeatLocations } from "./RepeatLocations";
import { TypeBars } from "./TypeBars";

const PANEL = "rounded-card bg-white p-4 ring-1 ring-hairline print:break-inside-avoid";

function Panel({ title, note, children, className }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn(PANEL, className)} aria-label={title}>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 className="text-title-2 text-ink">{title}</h2>
        {note ? <p className="text-caption text-steel">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Government Console → City Report: what the City spent on street repairs, where, and how fast,
 * for one year. Every number is computed from the completed-repair history (Simulated) by
 * src/lib/city-report.ts. "Export as PDF" prints this page (see PrintStyles).
 */
export function CityReportPage() {
  const history = useRepairHistory();
  const latest = useMemo(
    () => [...REPORT_YEARS].reverse().find((y) => repairsInYear(history, y).length > 0) ?? LATEST_YEAR,
    [history],
  );
  const [picked, setPicked] = useState<ReportYear | null>(null);
  const year = picked ?? latest;

  // The current year is still running: the label and every total end today (Chicago calendar).
  const today = useMemo(() => chicagoTodayIso(), []);
  const yearToDate = year === Number(today.slice(0, 4));
  const stats = useMemo(() => cityReportStats(history, year, yearToDate ? today : undefined), [history, year, yearToDate, today]);
  const aiInput = useMemo(() => aiInputFor(stats, history, yearToDate), [stats, history, yearToDate]);
  const hash = useMemo(() => statsHash(aiInput), [aiInput]);
  const prevTypes = useMemo(() => byType(repairsInYear(history, year - 1)), [history, year]);
  const empty = stats.kpis.repairs === 0;
  const period = yearToDate ? `Jan 1 to ${fmtDate(today)}` : `Jan 1 to Dec 31, ${year}`;

  return (
    <main className="mx-auto flex max-w-[1360px] flex-col gap-3 px-5 py-5 print:max-w-none print:gap-3 print:p-0">
      <PrintStyles />
      <p className="hidden text-caption text-steel print:block">Fix311 Government Console, City of Chicago</p>

      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-col">
          <h1 className="text-title-1 text-ink">City Report {year}</h1>
          <p className="flex flex-wrap items-center gap-2 text-caption text-steel">
            <span>
              {period}
              {yearToDate ? " (year to date)" : ""}
            </span>
            <HonestyTag kind="simulated" />
            <span>
              Demo · simulated history
              {stats.demoRepairs
                ? ` · includes ${stats.demoRepairs.toLocaleString("en-US")} demo ${stats.demoRepairs === 1 ? "completion" : "completions"}`
                : ""}
            </span>
          </p>
        </div>

        <div role="group" aria-label="Year" className="ml-auto flex h-11 items-center rounded-button bg-white ring-1 ring-hairline ring-inset print:hidden">
          {REPORT_YEARS.map((y) => (
            <button
              key={y}
              type="button"
              aria-pressed={y === year}
              onClick={() => setPicked(y)}
              className={cn(
                "h-11 min-w-16 rounded-button px-3 text-body-strong transition-colors",
                y === year ? "bg-lake text-white" : "text-ink hover:bg-muted",
              )}
            >
              {y}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-11 items-center gap-1.5 rounded-button bg-white px-3 text-body-strong text-ink ring-1 ring-hairline ring-inset hover:bg-muted print:hidden"
        >
          <Printer className="size-4" aria-hidden="true" />
          Export as PDF
        </button>
      </header>

      <KpiStrip kpis={stats.kpis} previous={stats.previous} year={year} yearToDate={yearToDate} />

      {empty ? (
        <section className={cn(PANEL, "flex flex-col items-start gap-2 py-8")}>
          <h2 className="text-title-2 text-ink">No completed repairs recorded for {year} yet</h2>
          <p className="text-body text-steel">Mark a job completed on the map to start this year's report.</p>
          <Link to="/city" className="inline-flex h-11 items-center rounded-button bg-lake px-4 text-body-strong text-white hover:bg-lake-deep print:hidden">
            Open the map
          </Link>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-12 gap-3 print:grid-cols-1">
            <AiSummary key={year} year={year} input={aiInput} hash={hash} className="col-span-5 print:col-span-1" />
            <Panel
              title="Spending by month"
              note={`${fmtUsd(stats.kpis.totalSpent)} in ${year}, by month completed`}
              className="col-span-7 print:col-span-1"
            >
              <MonthlySpendChart months={stats.monthly} title={`Spending by month, ${year}`} />
            </Panel>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Panel title="Spending by type" note="Total cost of completed repairs">
              <TypeBars
                rows={stats.byType.map((t) => ({
                  key: t.type,
                  label: t.label,
                  value: t.spent,
                  display: fmtUsdCompact(t.spent),
                  detail: `${t.repairs.toLocaleString("en-US")} repairs, ${fmtUsd(t.spent)}`,
                }))}
              />
            </Panel>
            <Panel title="Construction time by type" note="Average days on site">
              <TypeBars
                rows={[...stats.byType]
                  .sort((a, b) => (b.avgDaysOnSite ?? -1) - (a.avgDaysOnSite ?? -1))
                  .map((t) => {
                    const prev = prevTypes.find((p) => p.type === t.type)?.avgDaysOnSite ?? null;
                    return {
                      key: t.type,
                      label: t.label,
                      value: t.avgDaysOnSite,
                      display: fmtDays(t.avgDaysOnSite),
                      compare: stats.previous ? prev : null,
                      detail: prev !== null && stats.previous ? `${year - 1}: ${fmtDays(prev)}` : undefined,
                    };
                  })}
                compareLegend={`${year - 1} average`}
              />
            </Panel>
          </div>

          <Panel
            title="Most repaired areas"
            note={`Top 10 of ${stats.areas.length.toLocaleString("en-US")} areas with a repair in ${year}`}
            className="print:break-inside-auto"
          >
            <div className="grid grid-cols-12 gap-4 print:grid-cols-1">
              <div className="col-span-7 print:col-span-1">
                <AreasTable rows={stats.topAreas} caption={`Most repaired areas, ${year}`} />
              </div>
              <div className="col-span-5 flex flex-col gap-1.5 print:col-span-1 print:break-inside-avoid">
                <AreasMap areas={stats.areas} top={stats.topAreas} className="min-h-[320px] flex-1 print:h-[300px] print:min-h-0 print:flex-none" />
                <p className="flex items-center gap-2 text-caption text-steel">
                  <span aria-hidden="true" className="flex gap-0.5">
                    {["#E6F5FC", "#41B6E6", "#0E6E9E", "#0A587F"].map((c) => (
                      <span key={c} className="h-2 w-4 first:rounded-l-full last:rounded-r-full" style={{ background: c }} />
                    ))}
                  </span>
                  Fewer to more repairs
                </p>
              </div>
            </div>
          </Panel>

          <RepeatLocations rows={stats.repeatLocations} year={year} />
        </>
      )}
    </main>
  );
}
