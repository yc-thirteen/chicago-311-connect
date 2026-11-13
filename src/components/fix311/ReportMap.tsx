import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import type { ReportMapProps } from "./ReportMapInner";

export type { ReportMapProps, MapMode } from "./ReportMapInner";

const Inner = lazy(() => import("./ReportMapInner"));

/**
 * The shared Citizen-style map for BOTH platforms (SPEC §6): `mode="resident"` on the resident
 * home, `mode="city"` in the ward console. Client-only (maplibre needs the browser).
 */
export function ReportMap({
  className,
  ...props
}: ReportMapProps & { className?: string | undefined }) {
  const fallback = (
    <div className="size-full animate-pulse bg-[#E9EEF2]" aria-label="Loading map" />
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
