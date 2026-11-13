import NumberFlow from "@number-flow/react";
import { cn } from "@/lib/utils";
import { isNew, useRemoteLive, type Report } from "@/lib/reports-store";

/** Live monitoring above the map: new in the last 24 h, disputed, hazards now. */
export function MonitorStrip({ reports, className }: { reports: Report[]; className?: string | undefined }) {
  const live = useRemoteLive();
  const now = Date.now();
  const stats = [
    { label: "New in last 24h", value: reports.filter((r) => isNew(r, now)).length, dot: "bg-lake" },
    { label: "Disputed", value: reports.filter((r) => r.status === "disputed").length, dot: "bg-flag-red" },
    { label: "Hazards now", value: reports.filter((r) => r.hazard && r.status !== "verified_fixed").length, dot: "bg-flag-blue" },
  ];
  return (
    <div className={cn("flex items-center gap-1 rounded-card bg-white p-1 ring-1 ring-hairline ring-inset", className)} aria-live="polite">
      {stats.map((s) => (
        <div key={s.label} className="flex items-center gap-2 rounded-input px-3 py-1.5">
          <span aria-hidden="true" className={cn("size-2 rounded-full", s.dot)} />
          <span className="text-caption text-steel">{s.label}</span>
          <span className="text-body-strong text-ink">
            <NumberFlow value={s.value} locales="en-US" />
          </span>
        </div>
      ))}
      <span className="ml-1 flex items-center gap-1.5 rounded-input px-2.5 py-1.5 text-caption text-steel" title={live ? "Synced through Supabase realtime" : "Synced between tabs in this browser"}>
        <span aria-hidden="true" className={cn("size-1.5 rounded-full", live ? "bg-fixed-green" : "bg-steel")} />
        {live ? "Live" : "Live in this browser"}
      </span>
    </div>
  );
}
