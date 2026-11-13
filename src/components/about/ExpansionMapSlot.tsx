import { lazy, Suspense, useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import type { ExpansionCity } from "@/content/about";
import { cn } from "@/lib/utils";
import { CityDetails } from "./ExpansionMapParts";

const Inner = lazy(() => import("./ExpansionMapInner"));

/** Below this width the section shows a plain list and never loads maplibre. */
const DESKTOP_QUERY = "(min-width: 768px)";

/**
 * About → "Next steps": Chicago (Pilot) and the next cities with open 311 data.
 * Desktop: a light US map with three markers and dashed lines from Chicago (ExpansionMapInner,
 * lazy and client-only). Phones: a simple list. The list is CSS-switched so SSR has no flash;
 * the map chunk is only imported once a desktop-width media query matches.
 */
export function ExpansionMapSlot({
  cities,
  className,
}: {
  cities: ExpansionCity[];
  className?: string | undefined;
}) {
  const [desktop, setDesktop] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_QUERY);
    const update = () => setDesktop(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  const loading = (
    <div className="flex size-full items-center justify-center bg-[#E9EEF2]" role="status">
      <span className="rounded-chip bg-white/90 px-3 py-1.5 text-caption font-semibold text-steel">
        Loading map…
      </span>
    </div>
  );

  if (!cities.length) {
    return (
      <p className={cn("text-body text-steel", className)}>The expansion map is on its way.</p>
    );
  }

  return (
    <div className={cn("min-w-0", className)}>
      {/* Phones: list. */}
      <ul className="flex flex-col divide-y divide-hairline rounded-card bg-white ring-1 ring-hairline md:hidden">
        {cities.map((c) => (
          <li key={c.id} className="flex gap-3 px-4 py-3.5">
            <MapPin
              className={cn(
                "mt-1 size-4 shrink-0",
                c.status === "Pilot" ? "text-lake" : "text-steel",
              )}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <CityDetails city={c} />
            </div>
          </li>
        ))}
      </ul>

      {/* Desktop: map. */}
      <div
        role="region"
        aria-label="Expansion map: Chicago pilot and next cities"
        className="relative isolate hidden overflow-hidden rounded-card bg-[#E9EEF2] ring-1 ring-hairline md:block"
        style={{ aspectRatio: "16 / 11" }}
      >
        {desktop ? (
          <Suspense fallback={loading}>
            <Inner cities={cities} />
          </Suspense>
        ) : (
          loading
        )}
      </div>
    </div>
  );
}
