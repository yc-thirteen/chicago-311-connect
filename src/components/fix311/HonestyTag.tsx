import { cn } from "@/lib/utils";

const COPY = {
  simulated: "Simulated",
  assumption: "Assumption",
  "city-data": "City of Chicago data",
} as const;

export type HonestyKind = keyof typeof COPY;

/** "Simulated" / "Assumption" / "City of Chicago data". Required on every such number or record. */
export function HonestyTag({ kind, className }: { kind: HonestyKind; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-chip px-1.5 text-[11px] leading-none font-semibold",
        // #46546A: a darker steel so 11 px text clears 4.5:1 on the city muted surface (QA-D #15).
        kind === "city-data" ? "bg-sky text-lake" : "bg-muted text-[#46546A]",
        className,
      )}
    >
      {kind === "city-data" ? (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-flag-blue" />
      ) : (
        <span aria-hidden="true" className="size-1.5 rounded-full border border-[#46546A]" />
      )}
      {COPY[kind]}
    </span>
  );
}
