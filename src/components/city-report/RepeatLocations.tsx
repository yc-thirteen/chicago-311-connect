import { useId, useState } from "react";
import { Repeat2 } from "lucide-react";
import { REPAIR_TYPE_LABEL } from "@/lib/repair-history";
import type { RepeatRow } from "@/lib/city-report";
import { fmtDate, fmtUsd, REPEAT_MIN } from "@/lib/city-report";

const FIRST = 6;

/** Places repaired REPEAT_MIN+ times in two years, each with a nudge toward a permanent fix. */
export function RepeatLocations({ rows, year }: { rows: RepeatRow[]; year: number }) {
  const [all, setAll] = useState(false);
  const uid = useId();
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <section aria-labelledby={`${uid}-h`} className="rounded-card bg-white p-4 ring-1 ring-hairline">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 print:break-after-avoid">
        <h2 id={`${uid}-h`} className="text-title-2 text-ink">
          Repeat locations
        </h2>
        <p className="text-caption text-steel">
          Repaired {REPEAT_MIN} or more times in {year - 1}–{year}
        </p>
        <span className="ml-auto text-body-strong text-ink">
          {rows.length.toLocaleString("en-US")} {rows.length === 1 ? "place" : "places"}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-body text-steel">No place needed {REPEAT_MIN} or more repairs in two years.</p>
      ) : (
        <>
          <ul className="mt-3 grid grid-cols-3 gap-3 print:grid-cols-2">
            {shown.map((r) => (
              <li key={r.areaId} className="flex flex-col gap-1.5 rounded-[6px] bg-canvas p-3 print:break-inside-avoid">
                <p className="text-body-strong text-ink">{r.location}</p>
                <p className="text-caption text-steel">
                  <span className="text-data text-ink">{r.repairs.toLocaleString("en-US")} repairs</span>, {fmtUsd(r.spent)} total
                  <span className="block">
                    {r.types.map((t) => REPAIR_TYPE_LABEL[t]).join(", ")}, {fmtDate(r.firstOn)} to {fmtDate(r.lastOn)}
                  </span>
                </p>
                <p className="mt-auto flex items-center gap-1.5 text-caption font-semibold text-lake">
                  <Repeat2 className="size-4 shrink-0" aria-hidden="true" />
                  Consider a permanent fix instead of patching
                </p>
              </li>
            ))}
          </ul>
          {rows.length > FIRST ? (
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              aria-expanded={all}
              className="mt-2 inline-flex h-11 items-center rounded-button px-2 text-body-strong text-lake hover:bg-sky print:hidden"
            >
              {all ? "Show fewer" : `Show all ${rows.length.toLocaleString("en-US")}`}
            </button>
          ) : null}
          {!all && rows.length > FIRST ? (
            <p className="hidden text-caption text-steel print:block">
              And {(rows.length - FIRST).toLocaleString("en-US")} more places in the console.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
