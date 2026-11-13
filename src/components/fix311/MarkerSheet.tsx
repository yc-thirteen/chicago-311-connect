import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ChevronUp, MapPinned, X } from "lucide-react";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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

/**
 * Bottom sheet for a tapped marker on the resident map (SPEC §6.2). No dollar amounts.
 * Non-modal (no dimming overlay): the map stays visible and tappable above it, and tapping
 * another marker swaps the content. Capped at ~60% of the screen so ≥ 40% of the map shows;
 * anything taller scrolls inside the sheet.
 */
export function MarkerSheet({
  marker,
  onJoin,
  onOpenChange,
  roomy = true,
  short = false,
}: {
  marker: Report | undefined;
  onJoin: () => void;
  onOpenChange: (open: boolean) => void;
  /** Tall screens (≥ 700 px of map) also show the verify buttons in the compact sheet. */
  roomy?: boolean | undefined;
  /** Short screens (< 700 px of map): "More" moves into the header, "Open in Maps" waits for expand. */
  short?: boolean | undefined;
}) {
  const m = marker;
  // Opens compact (photo, neighbors, the main action) so the map stays ≥ 60% visible;
  // drag up or tap "More" for the tracker, verify buttons and links.
  const [expanded, setExpanded] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    setExpanded(false);
    if (!m) return;
    // Non-modal sheet: move focus to its heading so keyboard and screen-reader users land in it.
    const t = requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(t);
  }, [m?.id]);
  const scheduled = useScheduledForMarker(m?.id);
  const count = m ? m.neighbors : 0;
  const withYou = !!m && (m.joined || m.mine);
  const others = withYou ? Math.max(count - 1, 0) : count;
  const people = [...NEIGHBORS.slice(0, Math.min(others, 4)), ...(withYou ? [YOU] : [])];
  const canJoin = !!m && !withYou && m.status !== "verified_fixed" && m.kind !== "road_work";
  // Compact sheet: the main action only (Add my +1), plus verify when there's room or once joined.
  // `roomy` adds verify next to "+1" only when the map still keeps ≥ 60% (≥ 900 px of map).
  const verifyInCompact = !!m && m.kind !== "road_work" && (!canJoin || roomy);
  const showVerify = verifyInCompact;

  return (
    <Drawer open={!!m} onOpenChange={onOpenChange} modal={false}>
      <DrawerContent className={cn("mx-auto mt-0 max-w-[480px]", expanded ? "max-h-[70%]" : "max-h-[40%]")}>
        {m ? (
          <div
            className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]"
            onPointerDown={(e) => {
              dragFrom.current = e.clientY;
            }}
            onPointerUp={(e) => {
              // A short upward swipe expands; vaul still handles dragging down to close.
              if (dragFrom.current !== null && dragFrom.current - e.clientY > 32) setExpanded(true);
              dragFrom.current = null;
            }}
          >
            <div className="flex gap-3">
              <DemoPhoto
                photo={m.photo ?? "tilePothole"}
                showLabel={false}
                className="size-14 shrink-0 rounded-tile"
              />
              <div className="min-w-0 flex-1">
                <DrawerTitle ref={titleRef} tabIndex={-1} className="truncate text-title-2 outline-none">
                  {m.title}
                </DrawerTitle>
                <DrawerDescription className="mt-0.5 truncate text-caption text-steel">
                  {m.address}
                </DrawerDescription>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="inline-flex h-5 items-center rounded-chip bg-muted px-1.5 text-[11px] font-semibold text-ink">
                    {m.kind === "road_work"
                      ? `Crew working${m.until ? `, until ${m.until}` : ""}`
                      : m.hazard
                        ? `Hazard, ${m.age}`
                        : m.status === "disputed"
                          ? `Disputed, ${m.age}` // the tracker already says "Still broken"
                          : `${STATUS_LABEL[m.status]}, ${m.age}`}
                  </span>
                  <HonestyTag kind="simulated" />
                </div>
              </div>
              {short && !expanded ? (
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  aria-label="More about this report"
                  aria-expanded={false}
                  className="-mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-steel hover:bg-muted"
                >
                  <ChevronUp className="size-5" aria-hidden="true" />
                </button>
              ) : null}
              <DrawerClose asChild>
                <button
                  type="button"
                  aria-label="Close"
                  className="-mt-1 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-steel hover:bg-muted"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </DrawerClose>
            </div>

            {scheduled ? (
              <p className="mt-3 rounded-card bg-sky px-3.5 py-2.5 text-body-strong text-ink">
                Your ward scheduled this repair for {scheduled.month}
              </p>
            ) : null}

            {count > 0 ? (
              <div className="mt-3 flex items-center gap-3 rounded-card bg-marigold-tint px-3.5 py-2">
                <NeighborStack people={people} total={count} size={28} sentence={false} />
                <p className="text-body-strong leading-tight text-balance text-ink">
                  {withYou
                    ? others
                      ? `You and ${others} neighbors are on this`
                      : "You reported this"
                    : `${count} neighbors are on this`}
                </p>
              </div>
            ) : null}

            <div className="mt-3 grid gap-2">
              {canJoin ? (
                <Button size="lg" onClick={onJoin}>
                  Add my +1
                </Button>
              ) : null}
              {showVerify ? <VerifyButtons reportId={m.id} at={m} buttonClassName="h-12" /> : null}
            </div>

            {expanded ? (
              <>
                {m.kind === "road_work" ? null : (
                  <StatusTracker step={STEP[m.status]} disputed={m.status === "disputed"} className="mt-4" />
                )}
                {m.kind === "road_work" || verifyInCompact ? null : (
                  <div className="mt-3">
                    <VerifyButtons reportId={m.id} at={m} buttonClassName="h-12" />
                  </div>
                )}
              </>
            ) : null}

            <div className={cn("mt-2 grid grid-cols-2 gap-2", short && !expanded && "hidden")}>
              {expanded ? (
                <Button asChild variant="ghost" className="h-11">
                  <Link to="/resident/r/$id" params={{ id: m.id }}>
                    See the full report
                  </Link>
                </Button>
              ) : (
                <Button variant="ghost" className="h-11" onClick={() => setExpanded(true)} aria-expanded={false}>
                  <ChevronUp aria-hidden="true" />
                  More
                </Button>
              )}
              <Button asChild variant="ghost" className="h-11">
                <a href={openInMapsUrl(m)} target="_blank" rel="noreferrer">
                  <MapPinned aria-hidden="true" />
                  Open in Maps
                </a>
              </Button>
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
