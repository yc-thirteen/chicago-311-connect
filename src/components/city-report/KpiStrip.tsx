import NumberFlow, { type Format } from "@number-flow/react";
import type { KpiSummary } from "@/lib/city-report";
import { fmtDays, fmtNum, fmtPct, fmtUsdCompact } from "@/lib/city-report";

type Item = {
  label: string;
  value: number | null;
  format: Format;
  suffix?: string;
  prev: string | null;
};

/**
 * One compact strip with dividers (not cards): total spent, repairs, days on site, report to
 * verified fix, share verified by residents. The previous year's value sits under each figure.
 */
export function KpiStrip({ kpis, previous, year, yearToDate }: { kpis: KpiSummary; previous: KpiSummary | null; year: number; yearToDate: boolean }) {
  const py = year - 1;
  const prevLabel = (v: string) => `${py}${yearToDate ? " full year" : ""}: ${v}`;
  const items: Item[] = [
    {
      label: "Spent on repairs",
      value: kpis.repairs ? kpis.totalSpent : null,
      format: { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 },
      prev: previous ? prevLabel(fmtUsdCompact(previous.totalSpent)) : null,
    },
    {
      label: "Repairs completed",
      value: kpis.repairs || null,
      format: { maximumFractionDigits: 0 },
      prev: previous ? prevLabel(fmtNum(previous.repairs)) : null,
    },
    {
      label: "Avg. construction time",
      value: kpis.avgDaysOnSite === null ? null : Math.round(kpis.avgDaysOnSite * 10) / 10,
      format: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
      suffix: " days on site",
      prev: previous?.avgDaysOnSite != null ? prevLabel(fmtDays(previous.avgDaysOnSite)) : null,
    },
    {
      label: "Report to verified fix",
      value: kpis.avgDaysToVerified === null ? null : Math.round(kpis.avgDaysToVerified * 10) / 10,
      format: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
      suffix: " days",
      prev: previous?.avgDaysToVerified != null ? prevLabel(fmtDays(previous.avgDaysToVerified)) : null,
    },
    {
      label: "Verified fixed by residents",
      value: kpis.verifiedShare,
      format: { style: "percent", maximumFractionDigits: 0 },
      prev: previous?.verifiedShare != null ? prevLabel(fmtPct(previous.verifiedShare)) : null,
    },
  ];

  return (
    <dl className="grid grid-cols-5 divide-x divide-hairline rounded-card bg-white py-3 ring-1 ring-hairline print:break-inside-avoid">
      {items.map((it) => (
        <div key={it.label} className="flex min-w-0 flex-col gap-0.5 px-4">
          <dt className="text-caption text-steel">{it.label}</dt>
          <dd className="flex items-baseline gap-1 text-[24px] leading-[30px] font-bold tracking-[-0.015em] text-ink">
            {it.value === null ? (
              <span>–</span>
            ) : (
              <NumberFlow value={it.value} locales="en-US" format={it.format} />
            )}
            {it.suffix && it.value !== null ? <span className="text-caption font-medium text-steel">{it.suffix.trim()}</span> : null}
          </dd>
          <dd className="truncate text-caption text-steel print:whitespace-normal">{it.prev ?? " "}</dd>
        </div>
      ))}
    </dl>
  );
}
