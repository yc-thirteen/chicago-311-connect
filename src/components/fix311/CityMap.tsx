import { lazy, Suspense, type ComponentProps } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const Inner = lazy(() => import("./CityMapInner"));

/** Ward map with the block density layer. Client-only (maplibre needs the browser). */
export function CityMap({ className, ...props }: ComponentProps<typeof Inner> & { className?: string }) {
  const fallback = <div className="size-full animate-pulse bg-[#E9EEF2]" aria-label="Loading map" />;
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
