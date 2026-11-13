import { MapPin } from "lucide-react";
import type { ExpansionCity } from "@/content/about";
import { cn } from "@/lib/utils";
import { SourceLink } from "./primitives";

/**
 * PLACEHOLDER for the expansion map. Phase 2 (Subagent F) replaces this file's body with the real
 * `ExpansionMap` (client-only; maplibre must not run during SSR). Keep the export name and props:
 * NextSteps renders <ExpansionMapSlot cities={...} />.
 *
 * Until then it shows the pilot and next cities as a plain list over a quiet map-shaped box,
 * so the section still says something useful.
 */
export function ExpansionMapSlot({
  cities,
  className,
}: {
  cities: ExpansionCity[];
  className?: string | undefined;
}) {
  return (
    <div
      className={cn("relative overflow-hidden rounded-card bg-sky ring-1 ring-hairline", className)}
      style={{ aspectRatio: "16 / 10" }}
    >
      {/* Faint stripes: the map goes here. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-60 [background:repeating-linear-gradient(135deg,transparent_0_22px,rgb(65_182_230/0.12)_22px_24px)]"
      />
      <div className="relative flex h-full flex-col justify-end p-5">
        {cities.length ? (
          <ul className="flex flex-col gap-2.5">
            {cities.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <MapPin
                  className={cn(
                    "size-4 shrink-0",
                    c.status === "Pilot" ? "text-lake" : "text-steel",
                  )}
                  aria-hidden="true"
                />
                <span className="text-body-strong text-ink">{c.name}</span>
                <span
                  className={cn(
                    "inline-flex h-5 items-center rounded-chip px-1.5 text-[11px] leading-none font-semibold",
                    c.status === "Pilot"
                      ? "bg-lake text-white"
                      : "bg-white text-ink ring-1 ring-hairline ring-inset",
                  )}
                >
                  {c.status}
                </span>
                <SourceLink source={c.openData} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-caption text-steel">Expansion map</p>
        )}
      </div>
    </div>
  );
}
