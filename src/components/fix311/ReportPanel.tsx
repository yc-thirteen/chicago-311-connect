import { Flag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NEIGHBORS, type DemoMarker } from "@/lib/demo-content";
import { useThread } from "@/lib/comments-store";
import { ActivityTimeline } from "./ActivityTimeline";
import { DemoPhoto } from "./DemoPhoto";
import { HonestyTag } from "./HonestyTag";
import { NeighborStack } from "./NeighborStack";
import { STATUS_LABEL } from "./MapMarker";
import { StatusTracker, trackerProps } from "./StatusTracker";
import { useScheduledForMarker } from "./use-scheduled";

/**
 * Console view of one resident report, shown above its block's work order in "See details":
 * status, neighbors, and the report's conversation, where City staff post official replies.
 */
export function ReportPanel({ marker, onClose }: { marker: DemoMarker; onClose?: (() => void) | undefined }) {
  const thread = useThread(marker.id);
  const flagged = thread.filter((m) => m.flagged && !m.official).length;
  const scheduled = useScheduledForMarker(marker.id);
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
          <StatusTracker {...trackerProps(marker)} />
        </div>
        {marker.kind === "road_work" ? null : (
          <section aria-labelledby={`thread-h-${marker.id}`}>
            <div className="mb-3 flex items-center gap-2">
              <h3 id={`thread-h-${marker.id}`} className="text-title-2 text-ink">
                Conversation
              </h3>
              {flagged ? (
                <span className="inline-flex h-5 items-center gap-1 rounded-chip bg-red-tint px-1.5 text-[11px] leading-none font-semibold text-ink">
                  <Flag className="size-3 text-flag-red" aria-hidden="true" />
                  {flagged.toLocaleString("en-US")} flagged for review
                </span>
              ) : null}
            </div>
            <ActivityTimeline
              audience="city"
              reportId={marker.id}
              showTitle={false}
              collapse
              neighbors={marker.neighbors}
              scheduled={
                scheduled
                  ? { month: scheduled.month, treatment: scheduled.treatmentLabel, daysOnSite: scheduled.daysOnSite, cost: scheduled.costLabel }
                  : undefined
              }
            />
          </section>
        )}
      </div>
    </div>
  );
}
