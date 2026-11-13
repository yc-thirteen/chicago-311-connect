import { Link } from "@tanstack/react-router";
import { MapPinned } from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { NEIGHBORS, YOU, type ReportStatus } from "@/lib/demo-content";
import type { Report } from "@/lib/reports-store";
import { DemoPhoto } from "./DemoPhoto";
import { NeighborStack } from "./NeighborStack";
import { StatusTracker } from "./StatusTracker";
import { HonestyTag } from "./HonestyTag";
import { STATUS_LABEL } from "./MapMarker";
import { VerifyButtons } from "./VerifyButtons";
import { useScheduledForMarker } from "./use-scheduled";

const STEP: Record<ReportStatus, 0 | 1 | 2 | 3> = {
  reported: 0,
  crew_assigned: 1,
  city_complete: 2,
  verified_fixed: 3,
  disputed: 2,
};

/** Apple Maps opens the native app on iOS and maps.apple.com elsewhere. No routing in Fix311. */
export function openInMapsUrl(m: { lat: number; lng: number; address: string }) {
  return `https://maps.apple.com/?q=${encodeURIComponent(m.address || "Report")}&ll=${m.lat},${m.lng}`;
}

/** Bottom sheet for a tapped marker on the resident map (SPEC §6.2). No dollar amounts. */
export function MarkerSheet({
  marker,
  onJoin,
  onOpenChange,
}: {
  marker: Report | undefined;
  onJoin: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const m = marker;
  const scheduled = useScheduledForMarker(m?.id);
  const count = m ? m.neighbors : 0;
  const withYou = !!m && (m.joined || m.mine);
  const others = withYou ? Math.max(count - 1, 0) : count;
  const people = [...NEIGHBORS.slice(0, Math.min(others, 4)), ...(withYou ? [YOU] : [])];
  const canJoin = !!m && !withYou && m.status !== "verified_fixed" && m.kind !== "road_work";

  return (
    <Drawer open={!!m} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-[480px]">
        {m ? (
          <div className="max-h-[70vh] overflow-y-auto px-5 pt-2 pb-6">
            <div className="flex gap-3">
              <DemoPhoto
                photo={m.photo ?? "tilePothole"}
                showLabel={false}
                className="size-20 shrink-0 rounded-tile"
              />
              <div className="min-w-0 flex-1">
                <DrawerTitle className="text-title-2 text-balance">{m.title}</DrawerTitle>
                <DrawerDescription className="mt-0.5 text-caption text-steel">
                  {m.address}
                </DrawerDescription>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="inline-flex h-5 items-center rounded-chip bg-muted px-1.5 text-[11px] font-semibold text-ink">
                    {m.kind === "road_work"
                      ? `Crew working${m.until ? `, until ${m.until}` : ""}`
                      : m.hazard
                        ? `Hazard, ${m.age}`
                        : `${STATUS_LABEL[m.status]}, ${m.age}`}
                  </span>
                  <HonestyTag kind="simulated" />
                </div>
              </div>
            </div>

            {scheduled ? (
              <p className="mt-4 rounded-card bg-sky px-3.5 py-2.5 text-body-strong text-ink">
                Your ward scheduled this repair for {scheduled.month}
              </p>
            ) : null}

            {count > 0 ? (
              <div className="mt-4 flex items-center gap-3 rounded-card bg-marigold-tint p-3.5">
                <NeighborStack people={people} total={count} size={30} sentence={false} />
                <p className="text-body-strong leading-tight text-balance text-ink">
                  {withYou
                    ? others
                      ? `You and ${others} neighbors are on this`
                      : "You reported this"
                    : `${count} neighbors are on this`}
                </p>
              </div>
            ) : null}

            {m.kind === "road_work" ? null : (
              <StatusTracker
                step={STEP[m.status]}
                disputed={m.status === "disputed"}
                className="mt-5"
              />
            )}

            <div className="mt-6 grid gap-2">
              {canJoin ? (
                <Button size="lg" onClick={onJoin}>
                  Add my +1
                </Button>
              ) : null}
              {m.kind === "road_work" ? null : (
                <VerifyButtons
                  at={m}
                  onDone={(v) =>
                    toast(v === "fixed" ? "Confirmed fixed" : "Sent your still-broken photo", {
                      description: "Thanks. Neighbors and your ward see it.",
                    })
                  }
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button asChild variant="ghost">
                  <Link to="/resident/r/$id" params={{ id: m.id }}>
                    See the full report
                  </Link>
                </Button>
                <Button asChild variant="ghost">
                  <a href={openInMapsUrl(m)} target="_blank" rel="noreferrer">
                    <MapPinned aria-hidden="true" />
                    Open in Maps
                  </a>
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
