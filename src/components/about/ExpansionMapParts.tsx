import type { ExpansionCity } from "@/content/about";
import { cn } from "@/lib/utils";
import { SourceLink } from "./primitives";

/** One line under the city name: what the status means. Plain words, no ward numbers. */
const STATUS_LINE: Record<ExpansionCity["status"], string> = {
  Pilot: "Live now: one ward in Hyde Park.",
  Next: "Coming next: same app, their open 311 data.",
};

/** "Pilot" is lake blue, "Next" neutral. Always text, never color alone. */
export function CityStatusBadge({
  status,
  className,
}: {
  status: ExpansionCity["status"];
  className?: string | undefined;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-chip px-1.5 text-[11px] leading-none font-semibold",
        status === "Pilot"
          ? "bg-lake text-white"
          : "bg-white text-ink ring-1 ring-hairline ring-inset",
        className,
      )}
    >
      {status}
    </span>
  );
}

/** Body shared by the map popover and the phone list: name + badge, status line, open data source. */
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
          {city.name}
        </span>
        <CityStatusBadge status={city.status} />
      </p>
      <p className="mt-0.5 text-caption text-steel">{STATUS_LINE[city.status]}</p>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-caption font-semibold text-ink">311 data: open</span>
        <SourceLink source={city.openData} />
      </p>
    </>
  );
}
