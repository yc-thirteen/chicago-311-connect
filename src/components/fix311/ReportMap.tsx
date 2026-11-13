import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import type { ReportMapProps } from "./ReportMapInner";

export type { ReportMapProps, MapMode } from "./ReportMapInner";

const Inner = lazy(() => import("./ReportMapInner"));

/**
 * The shared Citizen-style map for BOTH platforms (SPEC §6): `mode="resident"` on the resident
 * home, `mode="city"` in the Government Console. Client-only (maplibre needs the browser).
 */
export function ReportMap({
  className,
  ...props
}: ReportMapProps & { className?: string | undefined }) {
  // On slow connections the map script can take a while: say so instead of a blank box.
  const fallback = (
    <div className="flex size-full items-center justify-center bg-[#E9EEF2]" role="status">
      <span className="rounded-chip bg-white/90 px-3 py-1.5 text-caption font-semibold text-steel">
        Loading map…
      </span>
    </div>
  );
  return (
    <div className={cn("relative isolate overflow-hidden", className)}>
      <ClientOnly fallback={fallback}>
        <Suspense fallback={fallback}>
          <Inner {...props} />
        </Suspense>
      </ClientOnly>
    </div>
  );
}
