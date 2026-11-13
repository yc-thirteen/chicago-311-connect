import type { ExpansionCity, Phase, PhaseId } from "@/content/about";
import { PHASES, phaseOf } from "@/content/about";
import { cn } from "@/lib/utils";

/**
 * Phase badge: white chip, phase-color dot, ink text ("Years 2–3"). Text carries the meaning;
 * the dot ties it to the map marker and the Market timeline. Never color alone.
 */
export function PhaseBadge({
  phase,
  short = false,
  className,
}: {
  phase: PhaseId;
  /** "Year 1" instead of "Year 1 · Pilot". */
  short?: boolean | undefined;
  className?: string | undefined;
}) {
  const p = phaseOf(phase);
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-chip bg-white px-1.5 text-[11px] leading-none font-semibold whitespace-nowrap text-ink ring-1 ring-hairline ring-inset",
        className,
      )}
    >
      <PhaseDot phase={p} className="size-2" />
      {short ? p.label : p.badge}
    </span>
  );
}

export function PhaseDot({ phase, className }: { phase: Phase; className?: string | undefined }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2.5 shrink-0 rounded-full", className)}
      style={{ backgroundColor: phase.color }}
    />
  );
}

/** Small legend: one row per phase, dot + label. Sits under the map, not over it. */
export function PhaseLegend({ className }: { className?: string | undefined }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-5 gap-y-2", className)} aria-label="Map legend">
      {PHASES.map((p) => (
        <li key={p.id} className="flex items-center gap-1.5 text-caption text-ink">
          <PhaseDot phase={p} className="size-3 ring-2 ring-white" />
          {p.badge}
        </li>
      ))}
    </ul>
  );
}

export const fmtPop = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })}M people`
    : `${Math.round(n / 1_000).toLocaleString("en-US")}K people`;

/** Body shared by the map popover and the phone list: name + badge, then population. */
export function CityDetails({
  city,
  headingId,
}: {
  city: ExpansionCity;
  headingId?: string | undefined;
}) {
  return (
    <>
      <p className="flex flex-wrap items-center gap-2">
        <span id={headingId} className="text-body-strong text-ink">
          {city.name}, {city.state}
        </span>
        <PhaseBadge phase={city.phase} />
      </p>
      <p className="mt-0.5 text-caption text-steel">{fmtPop(city.population)} (Census, 2024)</p>
    </>
  );
}
