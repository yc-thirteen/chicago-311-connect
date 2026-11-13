import { cn } from "@/lib/utils";
import type { PriorityInput, PriorityResult } from "@/lib/priority";
import type { Report } from "@/lib/reports-store";
import { ScoreBar } from "./ScoreBar";
import { ReasonChip } from "./ReasonChip";
import { UrgentFlag } from "./UrgentFlag";
import { WardPriorities } from "./WardPriorities";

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
          <p className="text-caption text-steel">
            {rows.length} open, {urgent} urgent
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
              className={cn("block w-full px-4 py-3 text-left transition-colors hover:bg-canvas", r.id === selectedId && "bg-sky hover:bg-sky")}
            >
              <span className="flex items-start gap-2.5">
                <span className="w-4 shrink-0 pt-0.5 text-caption text-steel tabular-nums">{i + 1}</span>
                <img src={`/icons/${r.report.category}.png`} alt="" className="size-7 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-body-strong text-ink">{r.report.address}</span>
                    {r.urgent ? <UrgentFlag /> : null}
                  </span>
                  <span className="block truncate text-caption text-steel">{r.report.title}</span>
                </span>
                <span className="shrink-0 text-body-strong text-ink tabular-nums">{r.score}</span>
              </span>
              <span className="mt-2 block pl-[3.25rem]">
                <ScoreBar points={r.points} score={r.score} />
              </span>
              {r.reasons.length ? (
                <span className="mt-2 flex flex-wrap gap-1 pl-[3.25rem]">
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
