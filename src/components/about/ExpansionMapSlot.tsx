import { lazy, Suspense, useEffect, useState } from "react";
import type { ExpansionCity } from "@/content/about";
import { phaseOf } from "@/content/about";
import { cn } from "@/lib/utils";
import { CityDetails, PhaseDot } from "./ExpansionMapParts";

const Inner = lazy(() => import("./ExpansionMapInner"));

/** Below this width the section shows a plain list and never loads maplibre. */
const DESKTOP_QUERY = "(min-width: 768px)";

/**
 * About → "Next steps": the expansion map. Desktop: a light US map with phase-colored markers and
 * dashed lines from Chicago (ExpansionMapInner, lazy and client-only). Phones: the same cities as
 * a list, in plan order. The list is CSS-switched so SSR has no flash; the map chunk is only
 * imported once a desktop-width media query matches.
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
      {/* Phones: list, in plan order. */}
      <ul className="flex flex-col divide-y divide-hairline rounded-card bg-white ring-1 ring-hairline md:hidden">
        {cities.map((c) => (
          <li key={c.id} className="flex gap-3 px-4 py-3.5">
            <PhaseDot phase={phaseOf(c.phase)} className="mt-1.5 size-3" />
            <div className="min-w-0">
              <CityDetails city={c} />
            </div>
          </li>
        ))}
      </ul>

      {/* Desktop: map. */}
      <div
        role="region"
        aria-label="Expansion map: Chicago first, then Illinois, then large cities in other states, then New York and Los Angeles"
        className="relative isolate hidden overflow-hidden rounded-card bg-[#E9EEF2] ring-1 ring-hairline md:block"
        style={{ aspectRatio: "16 / 9" }}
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
