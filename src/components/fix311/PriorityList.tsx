import { cn } from "@/lib/utils";
import type { PriorityInput, PriorityResult } from "@/lib/priority";
import type { Report } from "@/lib/reports-store";
import { ScoreBar } from "./ScoreBar";
import { ReasonChip } from "./ReasonChip";
import { UrgentFlag } from "./UrgentFlag";
import { WardPriorities } from "./WardPriorities";
import { LiveDot } from "./MonitorStrip";

export type RankedRow = PriorityResult & { input: PriorityInput; report: Report };

/** Left column (SPEC §7.8): urgent first, then score. Ranked by a public formula. */
export function PriorityList({
  rows,
  selectedId,
  onSelect,
  onHover,
}: {
  rows: RankedRow[];
  selectedId: string | null;
  onSelect: (row: RankedRow) => void;
  onHover: (row: RankedRow | null) => void;
}) {
  const urgent = rows.filter((r) => r.urgent).length;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3">
        <div>
          <h2 className="text-title-2 text-ink">Priorities</h2>
          <p className="flex items-center gap-2.5 text-caption text-steel">
            {rows.length} open, {urgent} urgent
            <LiveDot />
          </p>
        </div>
        <WardPriorities />
      </div>
      <ol className="min-h-0 flex-1 divide-y divide-hairline overflow-y-auto" onMouseLeave={() => onHover(null)}>
        {rows.map((r, i) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onSelect(r)}
              onMouseEnter={() => onHover(r)}
              onFocus={() => onHover(r)}
              aria-current={r.id === selectedId ? "true" : undefined}
              className={cn("block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-canvas", r.id === selectedId && "bg-sky hover:bg-sky")}
            >
              <span className="flex items-start gap-2.5">
                <span className="w-4 shrink-0 pt-1 text-caption text-steel tabular-nums">{i + 1}</span>
                <img src={`/icons/${r.report.category}.png`} alt="" className="size-8 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-body-strong leading-snug text-ink" title={r.report.address}>
                    {r.report.address}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5">
                    {r.urgent ? <UrgentFlag /> : null}
                    <span className="truncate text-caption text-steel" title={r.report.title}>
                      {r.report.title}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 pt-0.5 text-right">
                  <span className="block text-title-2 leading-none text-ink tabular-nums">{r.score}</span>
                  <span className="block text-[10px] text-steel">score</span>
                </span>
              </span>
              <span className="mt-2.5 block pl-[3.5rem]">
                <ScoreBar points={r.points} score={r.score} />
              </span>
              {r.reasons.length ? (
                <span className="mt-2 flex flex-col items-start gap-1 pl-[3.5rem]">
                  {r.reasons.slice(0, 2).map((reason) => (
                    <ReasonChip key={reason.component} reason={reason} />
                  ))}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ol>
      <p className="border-t border-hairline px-4 py-2.5 text-caption text-steel">Ranked by a public formula. AI only reads photos.</p>
    </div>
  );
}
