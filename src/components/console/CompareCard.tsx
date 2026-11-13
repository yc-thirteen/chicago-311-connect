import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export type CompareRow = { label: string; now: number; after: number; unit?: string | undefined };

/**
 * "Compare": the effect of the selected projects, Now vs After plan, as paired bars on one shared
 * scale per row (same pattern and colors as StatFigure: steel-gray = Now, flag blue = After plan).
 * Every bar has its figure next to it; the legend names both. Dismissible (floats over the map).
 */
export function CompareCard({ rows, onClose }: { rows: CompareRow[]; onClose: () => void }) {
  return (
    <section aria-labelledby="compare-title" className="w-[288px] rounded-card bg-card p-3 shadow-float ring-1 ring-hairline">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 id="compare-title" className="text-body-strong text-ink">
            Now vs after the plan
          </h3>
          <p className="flex items-center gap-3 text-[11px] text-steel">
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="h-2 w-3 rounded-full bg-[#C3CCD6]" /> Now
            </span>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="h-2 w-3 rounded-full bg-flag-blue" /> After plan
            </span>
          </p>
        </div>
        <Button variant="ghost" size="icon" className="-mt-1.5 -mr-1.5 size-11 text-steel" aria-label="Close compare" onClick={onClose}>
          <X />
        </Button>
      </div>
      <dl className="mt-1 space-y-2">
        {rows.map((r) => {
          const max = Math.max(r.now, r.after, 1);
          return (
            <div key={r.label}>
              <dt className="text-caption font-semibold text-ink">{r.label}</dt>
              {(
                [
                  ["Now", r.now, "bg-[#C3CCD6]"],
                  ["After plan", r.after, "bg-flag-blue"],
                ] as const
              ).map(([name, v, bar]) => (
                <dd key={name} className="mt-0.5 grid grid-cols-[1fr_auto] items-center gap-2">
                  <span className="sr-only">{name}:</span>
                  <span className="h-2 rounded-full bg-muted">
                    <span className={`block h-full rounded-full ${bar}`} style={{ width: `${(v / max) * 100}%` }} />
                  </span>
                  <span className="w-14 text-right text-caption text-ink tabular-nums">
                    {v.toLocaleString("en-US")}
                    {r.unit ?? ""}
                  </span>
                </dd>
              ))}
            </div>
          );
        })}
      </dl>
    </section>
  );
}
