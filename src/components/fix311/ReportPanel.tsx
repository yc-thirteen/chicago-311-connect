import { useState } from "react";
import { CheckCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NEIGHBORS, type DemoMarker } from "@/lib/demo-content";
import { blockForMarker } from "@/lib/ward";
import type { WardPlan } from "@/lib/ward-plan";
import { ActivityTimeline } from "./ActivityTimeline";
import { DemoPhoto } from "./DemoPhoto";
import { FixSheet } from "./FixSheet";
import { HonestyTag } from "./HonestyTag";
import { NeighborStack } from "./NeighborStack";
import { STATUS_LABEL } from "./MapMarker";
import { StatusTracker } from "./StatusTracker";

const STEP = { reported: 0, crew_assigned: 1, city_complete: 2, verified_fixed: 3, disputed: 2 } as const;

/** Console panel for one resident report (a clicked marker). "Fix this" funds its block. */
export function ReportPanel({ marker, plan, onClose }: { marker: DemoMarker; plan: WardPlan; onClose: () => void }) {
  const [fixOpen, setFixOpen] = useState(false);
  const block = blockForMarker(marker.id);
  const funded = block ? plan.funded.find((f) => f.blockId === block.id) : undefined;
  const fixed = marker.status === "verified_fixed";

  return (
    <div className="flex min-h-full flex-col">
      <div className="relative">
        <DemoPhoto photo={marker.photo ?? "tilePothole"} className="h-44 w-full" />
        <Button variant="secondary" size="icon" aria-label="Close report" onClick={onClose} className="absolute top-3 right-3 bg-white/95 shadow-float">
          <X />
        </Button>
        <HonestyTag kind="simulated" className="absolute top-4 left-3" />
      </div>

      <div className="space-y-4 px-5 py-4">
        <div>
          <h2 className="text-title-1 text-ink">{marker.title}</h2>
          <p className="mt-0.5 text-body text-steel">{marker.address}</p>
          <p className="mt-1 text-caption font-semibold text-ink">
            {marker.hazard ? `Hazard, ${marker.age}` : `${STATUS_LABEL[marker.status]}, ${marker.age}`}
            {block ? <span className="font-normal text-steel"> on {block.name}</span> : null}
          </p>
        </div>

        {marker.neighbors > 0 ? (
          <div className="flex items-center gap-3 rounded-card bg-marigold-tint p-3">
            <NeighborStack people={NEIGHBORS.slice(0, Math.min(marker.neighbors, 4))} total={marker.neighbors} size={28} sentence={false} />
            <p className="text-body-strong text-ink">{marker.neighbors} neighbors on this</p>
          </div>
        ) : null}

        <div className="rounded-card p-3.5 ring-1 ring-hairline ring-inset">
          <StatusTracker step={STEP[marker.status]} disputed={marker.status === "disputed"} />
        </div>

        {marker.id === "m1" ? <ActivityTimeline audience="city" showTitle={false} /> : null}
      </div>

      <div className="sticky bottom-0 mt-auto border-t border-hairline bg-card px-5 py-3">
        {fixed || !block ? (
          <p className="flex items-center gap-2 text-body-strong text-green-ink">
            <CheckCheck className="size-4" strokeWidth={2.5} aria-hidden="true" />
            {fixed ? "Fixed together. Neighbors confirmed it." : "No block repair needed for this report."}
          </p>
        ) : funded ? (
          <p className="rounded-card bg-sky px-3.5 py-2.5 text-body-strong text-ink">Funded for {block.draft.month}</p>
        ) : (
          <Button className="w-full" onClick={() => setFixOpen(true)}>
            Fix this
          </Button>
        )}
      </div>

      <FixSheet block={block} quantities={undefined} open={fixOpen} onOpenChange={setFixOpen} />
    </div>
  );
}
