import { CheckCheck, HardHat } from "lucide-react";
import { cn } from "@/lib/utils";
import { NEIGHBORS } from "@/lib/demo-content";
import { Avatar, NeighborStack } from "./NeighborStack";
import { DemoPhoto } from "./DemoPhoto";
import { HonestyTag } from "./HonestyTag";

/** The closing card: before/after, then the people who made it happen. */
export function FixedTogether({ className }: { className?: string | undefined }) {
  const maya = NEIGHBORS[0]!;
  return (
    <article className={cn("overflow-hidden rounded-card bg-card ring-1 ring-hairline ring-inset", className)}>
      <div className="grid grid-cols-2 gap-0.5">
        <DemoPhoto photo="potholeBefore" className="aspect-square w-full" />
        <DemoPhoto photo="potholeAfter" tone="light" className="aspect-square w-full" />
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-title-2 text-green-ink">
            <span className="inline-flex size-7 items-center justify-center rounded-full bg-fixed-green text-ink" aria-hidden="true">
              <CheckCheck className="size-4" strokeWidth={2.5} />
            </span>
            Fixed together
          </h3>
          <HonestyTag kind="simulated" />
        </div>
        <p className="mt-1 text-caption text-steel">S Woodlawn Ave &amp; E 58th St, 13 days</p>

        <dl className="mt-4 grid grid-cols-3 gap-3">
          <div>
            <dt className="text-caption text-steel">Reported</dt>
            <dd className="mt-1.5 flex flex-col items-start gap-1">
              <Avatar person={maya} size={32} />
              <span className="text-caption font-semibold text-ink">Maya R.</span>
            </dd>
          </div>
          <div>
            <dt className="text-caption text-steel">Fixed</dt>
            <dd className="mt-1.5 flex flex-col items-start gap-1">
              <span className="inline-flex size-8 items-center justify-center rounded-full bg-ink text-white ring-2 ring-white" aria-hidden="true">
                <HardHat className="size-4" />
              </span>
              <span className="text-caption font-semibold text-ink">CDOT crew</span>
            </dd>
          </div>
          <div>
            <dt className="text-caption text-steel">Confirmed</dt>
            <dd className="mt-1.5 flex flex-col items-start gap-1">
              <NeighborStack people={NEIGHBORS.slice(1, 4)} total={6} size={32} max={3} sentence={false} />
              <span className="text-caption font-semibold text-ink">6 neighbors</span>
            </dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
