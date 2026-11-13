import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NEIGHBORS, type DemoMarker } from "@/lib/demo-content";
import { ActivityTimeline } from "./ActivityTimeline";
import { DemoPhoto } from "./DemoPhoto";
import { HonestyTag } from "./HonestyTag";
import { NeighborStack } from "./NeighborStack";
import { STATUS_LABEL } from "./MapMarker";
import { StatusTracker } from "./StatusTracker";

const STEP = { reported: 0, crew_assigned: 1, city_complete: 2, verified_fixed: 3, disputed: 2 } as const;

/** Console view of one resident report, shown above its block's work order in "See details". */
export function ReportPanel({ marker, onClose }: { marker: DemoMarker; onClose?: (() => void) | undefined }) {
  return (
    <div className="flex flex-col">
      <div className="relative">
        <DemoPhoto photo={marker.photo ?? "tilePothole"} className="h-40 w-full" />
        {onClose ? (
          <Button variant="secondary" size="icon" aria-label="Close report" onClick={onClose} className="absolute top-3 right-3 bg-white/95 shadow-float">
            <X />
          </Button>
        ) : null}
        <HonestyTag kind="simulated" className="absolute top-4 left-3" />
      </div>
      <div className="space-y-4 px-5 py-4">
        <div>
          <h2 className="text-title-1 text-ink">{marker.title}</h2>
          <p className="mt-0.5 text-body text-steel">{marker.address}</p>
          <p className="mt-1 text-caption font-semibold text-ink">{marker.hazard ? `Hazard, ${marker.age}` : `${STATUS_LABEL[marker.status]}, ${marker.age}`}</p>
        </div>
        {marker.neighbors > 0 ? (
          <div className="flex items-center gap-3 rounded-card bg-marigold-tint p-3">
            <NeighborStack people={NEIGHBORS.slice(0, Math.min(marker.neighbors, 4))} total={marker.neighbors} size={28} sentence={false} />
            <p className="text-body-strong text-ink">{marker.neighbors.toLocaleString("en-US")} neighbors on this</p>
          </div>
        ) : null}
        <div className="rounded-card p-3.5 ring-1 ring-hairline ring-inset">
          <StatusTracker step={STEP[marker.status]} disputed={marker.status === "disputed"} />
        </div>
        {marker.id === "m1" ? <ActivityTimeline audience="city" showTitle={false} neighbors={marker.neighbors} /> : null}
      </div>
    </div>
  );
}
