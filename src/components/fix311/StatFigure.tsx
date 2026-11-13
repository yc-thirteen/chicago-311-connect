import NumberFlow, { type Format } from "@number-flow/react";
import { cn } from "@/lib/utils";
import { HonestyTag, type HonestyKind } from "./HonestyTag";

/**
 * One big figure + a tiny before/after comparison (SPEC §7.6).
 * The bars are thin (8 px), share one scale, and carry their own text labels.
 */
export function StatFigure({
  label,
  value,
  format,
  suffix,
  before,
  after,
  unit,
  tag,
  className,
}: {
  label: string;
  value: number;
  format?: Format | undefined;
  suffix?: string | undefined;
  before: number;
  after: number;
  unit: string;
  tag: HonestyKind;
  className?: string | undefined;
}) {
  const max = Math.max(before, after, 1);
  const rows = [
    { name: "Before Fix311", v: before, bar: "bg-[#C3CCD6]" },
    { name: "With Fix311", v: after, bar: "bg-flag-blue" },
  ];
  return (
    <figure className={cn("min-w-0", className)}>
      <figcaption className="flex items-center justify-between gap-2">
        <span className="text-body-strong text-ink">{label}</span>
        <HonestyTag kind={tag} />
      </figcaption>
      <p className="mt-1 text-data-xl text-ink">
        <NumberFlow value={value} locales="en-US" {...(format ? { format } : {})} {...(suffix ? { suffix } : {})} />
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1.5">
        {rows.map((r) => (
          <div key={r.name} className="contents">
            <dt className="text-caption text-steel">{r.name}</dt>
            <dd className="h-2 rounded-full bg-muted">
              <span className={cn("block h-full rounded-full", r.bar)} style={{ width: `${(r.v / max) * 100}%` }} />
            </dd>
            <dd className="text-right text-caption font-semibold text-ink">
              {r.v.toLocaleString("en-US")} {unit}
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
