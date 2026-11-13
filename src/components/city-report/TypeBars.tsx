import { cn } from "@/lib/utils";

export type TypeBarRow = {
  key: string;
  label: string;
  value: number | null;
  /** Shown at the bar tip. */
  display: string;
  /** Optional comparison tick (previous year), same scale. */
  compare?: number | null | undefined;
  compareLabel?: string | undefined;
  /** Extra text for hover and screen readers. */
  detail?: string | undefined;
};

/**
 * Horizontal bars, one series, value at the tip (HTML, so they print crisply). An optional thin
 * ink tick marks the previous year on the same scale; a legend line explains it.
 */
export function TypeBars({ rows, compareLegend }: { rows: TypeBarRow[]; compareLegend?: string | undefined }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.value ?? 0, r.compare ?? 0]));
  const hasCompare = rows.some((r) => r.compare != null);
  return (
    <div>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => {
          const pct = ((r.value ?? 0) / max) * 100;
          const cmp = r.compare != null ? (r.compare / max) * 100 : null;
          return (
            <li
              key={r.key}
              className="grid grid-cols-[96px_1fr] items-center gap-3"
              title={r.detail}
            >
              <span className="truncate text-body text-ink">{r.label}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="relative h-6 min-w-0 flex-1">
                  <span
                    aria-hidden="true"
                    className={cn("absolute inset-y-0 left-0 rounded-r-[4px] bg-lake", !r.value && "hidden")}
                    style={{ width: `${pct}%` }}
                  />
                  {cmp !== null ? (
                    <span
                      aria-hidden="true"
                      className="absolute -inset-y-1 w-0.5 rounded-full bg-ink shadow-[0_0_0_1.5px_white]"
                      style={{ left: `calc(${cmp}% - 1px)` }}
                    />
                  ) : null}
                </span>
                <span className="w-[84px] shrink-0 text-right text-data text-ink">
                  {r.display}
                  {r.detail ? <span className="sr-only">. {r.detail}</span> : null}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {hasCompare && compareLegend ? (
        <p className="mt-2 flex items-center gap-1.5 text-caption text-steel">
          <span aria-hidden="true" className="inline-block h-3 w-0.5 rounded-full bg-ink" />
          {compareLegend}
        </p>
      ) : null}
    </div>
  );
}
