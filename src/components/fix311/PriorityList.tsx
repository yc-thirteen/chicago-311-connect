import { cn } from "@/lib/utils";
import type { PriorityInput, PriorityResult } from "@/lib/priority";
import type { Report } from "@/lib/reports-store";
import { ScoreBar } from "./ScoreBar";
import { ReasonChip } from "./ReasonChip";
import { UrgentFlag } from "./UrgentFlag";
import { PriorityWeights } from "./PriorityWeights";
import { LiveDot } from "./MonitorStrip";
import { WhyUrgent } from "./BlockPopover";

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
        <PriorityWeights />
      </div>
      <ol className="min-h-0 flex-1 divide-y divide-hairline overflow-y-auto overscroll-contain" onMouseLeave={() => onHover(null)}>
        {rows.map((r, i) => (
          <li
            key={r.id}
            onMouseEnter={() => onHover(r)}
            className={cn("px-3 py-2.5 transition-colors hover:bg-canvas", r.id === selectedId && "bg-sky hover:bg-sky")}
          >
            {/* The row's main control: opens the report on the map. Score bar and "Why urgent?" are siblings. */}
            <button
              type="button"
              onClick={() => onSelect(r)}
              onFocus={() => onHover(r)}
              aria-current={r.id === selectedId ? "true" : undefined}
              className="flex min-h-11 w-full items-start gap-2 rounded-input text-left"
            >
              <span className="w-4 shrink-0 pt-1 text-caption text-steel tabular-nums">{i + 1}</span>
              <img src={`/icons/${r.report.category}.png`} alt="" className="size-8 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-body-strong leading-snug text-balance text-ink" title={r.report.address}>
                  {r.report.address}
                </span>
                <span className="mt-0.5 flex items-start gap-1.5">
                  {r.urgent ? <UrgentFlag className="mt-px shrink-0" /> : null}
                  <span className="line-clamp-2 text-caption text-steel" title={r.report.title}>
                    {r.report.title}
                  </span>
                </span>
              </span>
              <span className="shrink-0 pt-0.5 text-right">
                <span className="block text-title-2 leading-none text-ink tabular-nums">{r.score}</span>
                <span className="block text-[10px] text-steel">score</span>
              </span>
            </button>
            <span className="mt-2 block pl-6">
              <ScoreBar points={r.points} score={r.score} />
            </span>
            {r.reasons.length ? (
              <span className="mt-2 flex flex-col items-start gap-1 pl-6">
                {r.reasons.slice(0, 2).map((reason) => (
                  <ReasonChip key={reason.component} reason={reason} />
                ))}
              </span>
            ) : null}
            {r.urgent ? (
              <span className="mt-1 block pl-6">
                <WhyUrgent row={r} compact />
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      <p className="border-t border-hairline px-4 py-2.5 text-caption text-steel">Ranked by a public formula. AI only reads photos.</p>
    </div>
  );
}
