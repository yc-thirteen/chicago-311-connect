import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import type { AreaRow } from "@/lib/city-report";
import { cn } from "@/lib/utils";

const Inner = lazy(() => import("./AreasMapInner"));

/** Small heat map of where repairs happened (client-only; the table beside it is the accessible view). */
export function AreasMap({ areas, top, className }: { areas: AreaRow[]; top: AreaRow[]; className?: string | undefined }) {
  const fallback = (
    <div className="flex size-full items-center justify-center bg-[#E9EEF2]" role="status">
      <span className="rounded-chip bg-white/90 px-3 py-1.5 text-caption font-semibold text-steel">Loading map…</span>
    </div>
  );
  return (
    <div
      role="region"
      aria-label="Heat map of completed repairs. The numbered dots are the most repaired areas in the table."
      className={cn("relative isolate overflow-hidden rounded-[6px] bg-[#E9EEF2] ring-1 ring-hairline", className)}
    >
      <ClientOnly fallback={fallback}>
        <Suspense fallback={fallback}>
          <Inner areas={areas} top={top} />
        </Suspense>
      </ClientOnly>
    </div>
  );
}
