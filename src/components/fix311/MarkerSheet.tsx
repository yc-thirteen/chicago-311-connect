import { Link } from "@tanstack/react-router";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { NEIGHBORS, YOU, type DemoMarker, type ReportStatus } from "@/lib/demo-content";
import { scheduledBlockFor, useWardPlan } from "@/lib/ward-plan";
import { DemoPhoto } from "./DemoPhoto";
import { NeighborStack } from "./NeighborStack";
import { StatusTracker } from "./StatusTracker";
import { HonestyTag } from "./HonestyTag";
import { STATUS_LABEL } from "./MapMarker";

const STEP: Record<ReportStatus, 0 | 1 | 2 | 3> = {
  reported: 0,
  crew_assigned: 1,
  city_complete: 2,
  verified_fixed: 3,
  disputed: 2,
};

/** Bottom sheet for a tapped map marker (SPEC §6). */
export function MarkerSheet({
  marker,
  mine,
  joined,
  onJoin,
  onOpenChange,
}: {
  marker: DemoMarker | undefined;
  mine: boolean;
  joined: boolean;
  onJoin: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const plan = useWardPlan();
  const open = !!marker;
  const m = marker;
  // `neighbors` already includes you when you've joined (the home screen merges your +1 in).
  const count = m ? m.neighbors : 0;
  const withYou = joined || mine;
  const others = withYou ? Math.max(count - 1, 0) : count;
  const people = [...NEIGHBORS.slice(0, Math.min(others, 4)), ...(withYou ? [YOU] : [])];
  const canJoin = m && !mine && !joined && m.status !== "verified_fixed";

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-[480px]">
        {m ? (
          <div className="px-5 pt-2 pb-6">
            <div className="flex gap-3">
              <DemoPhoto photo={m.photo ?? "tilePothole"} showLabel={false} className="size-20 shrink-0 rounded-tile" />
              <div className="min-w-0 flex-1">
                <DrawerTitle className="text-title-2 text-balance">{m.title}</DrawerTitle>
                <DrawerDescription className="mt-0.5 text-caption text-steel">{m.address}</DrawerDescription>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="inline-flex h-5 items-center rounded-chip bg-muted px-1.5 text-[11px] font-semibold text-ink">
                    {m.hazard ? `Hazard, ${m.age}` : `${STATUS_LABEL[m.status]}, ${m.age}`}
                  </span>
                  <HonestyTag kind="simulated" />
                </div>
              </div>
            </div>

            {(() => {
              const b = m ? scheduledBlockFor(plan, m.id) : undefined;
              return b ? (
                <p className="mt-4 rounded-card bg-sky px-3.5 py-2.5 text-body-strong text-ink">
                  Your ward scheduled this repair for {b.draft.month}
                </p>
              ) : null;
            })()}

            {count > 0 ? (
              <div className="mt-5 flex items-center gap-3 rounded-card bg-marigold-tint p-3.5">
                <NeighborStack people={people} total={count} size={30} sentence={false} />
                <p className="text-body-strong leading-tight text-balance text-ink">
                  {withYou ? (others ? `You and ${others} neighbors are on this` : "You reported this") : `${count} neighbors are on this`}
                </p>
              </div>
            ) : null}

            <StatusTracker step={STEP[m.status]} disputed={m.status === "disputed"} className="mt-5" />

            <div className="mt-6 grid gap-2">
              {canJoin ? (
                <Button size="lg" onClick={onJoin}>
                  Add my +1
                </Button>
              ) : (
                <Button size="lg" variant="secondary" onClick={() => onOpenChange(false)}>
                  {mine || joined ? "You're on this one" : "Close"}
                </Button>
              )}
              <Button asChild size="lg" variant="ghost">
                <Link to="/resident/r/$id" params={{ id: m.id }}>
                  See the full report
                </Link>
              </Button>
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
