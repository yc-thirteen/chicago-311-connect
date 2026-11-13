import { cn } from "@/lib/utils";
import type { DemoMarker } from "@/lib/demo-content";
import { distanceM, formatDistance } from "@/lib/geo";
import { DemoPhoto } from "./DemoPhoto";

/** How a road issue reads to a resident trying to avoid it. */
export function headsUpText(m: DemoMarker) {
  if (m.kind === "road_work") {
    const stretch = m.address.includes(",")
      ? m.address.slice(m.address.indexOf(",") + 2)
      : m.address;
    return `${m.title}, ${stretch}${m.until ? `, until ${m.until}` : ""}`;
  }
  if (m.hazard) return `${m.title} at ${m.address}, ${m.age}`;
  return `${m.title} at ${m.address}`;
}

function LineSwatch({ m }: { m: DemoMarker }) {
  const work = m.kind === "road_work" || m.status === "crew_assigned";
  const ice = !work && (m.hazard || m.category === "ice" || m.category === "snow");
  return (
    <span
      aria-hidden="true"
      className={cn("h-1.5 w-5 shrink-0 rounded-full", work ? "bg-ink" : ice ? "" : "bg-flag-red")}
      style={
        ice
          ? { background: "repeating-linear-gradient(90deg, #41B6E6 0 5px, transparent 5px 8px)" }
          : undefined
      }
    />
  );
}

/**
 * "Heads up near you" (SPEC §6.2): the 3 closest road issues (reports with a block segment),
 * nearest first, so residents can avoid damaged roads and road work. No routing.
 */
export function HeadsUpCard({
  reports,
  from,
  onPick,
  className,
}: {
  reports: DemoMarker[];
  from: { lat: number; lng: number };
  onPick: (id: string) => void;
  className?: string | undefined;
}) {
  const rows = reports
    .filter((r) => r.segment && r.status !== "verified_fixed")
    .map((r) => ({ r, d: distanceM(from, r) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  if (!rows.length) return null;
  return (
    <section
      aria-labelledby="headsup-h"
      className={cn("rounded-sheet bg-card p-3 shadow-float", className)}
    >
      <h2 id="headsup-h" className="px-1 text-body-strong text-ink">
        Heads up near you
      </h2>
      <ul className="mt-1.5 divide-y divide-hairline">
        {rows.map(({ r, d }) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onPick(r.id)}
              className="flex w-full items-center gap-3 rounded-tile px-1 py-2 text-left"
            >
              <DemoPhoto
                photo={r.photo ?? "tilePothole"}
                showLabel={false}
                className="size-10 shrink-0 rounded-input"
              />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-caption leading-snug font-semibold text-ink">
                  {headsUpText(r)}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-steel">
                  <LineSwatch m={r} />
                  {formatDistance(d)} away
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
