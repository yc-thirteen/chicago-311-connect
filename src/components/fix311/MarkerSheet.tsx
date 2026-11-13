import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { ChevronUp, MapPinned, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NEIGHBORS, YOU } from "@/lib/demo-content";
import type { Report } from "@/lib/reports-store";
import { DemoPhoto } from "./DemoPhoto";
import { NeighborStack } from "./NeighborStack";
import { StatusTracker, trackerProps } from "./StatusTracker";
import { HonestyTag } from "./HonestyTag";
import { STATUS_LABEL } from "./MapMarker";
import { VerifyButtons } from "./VerifyButtons";
import { scheduledLine, useScheduledForMarker } from "./use-scheduled";
import { ThreadPreview } from "./thread/ThreadPreview";
import { CityUpdateBanner } from "./thread/CityUpdateBanner";

/** Apple Maps opens the native app on iOS and maps.apple.com elsewhere. No routing in Fix311. */
export function openInMapsUrl(m: { lat: number; lng: number; address: string }) {
  return `https://maps.apple.com/?q=${encodeURIComponent(m.address || "Report")}&ll=${m.lat},${m.lng}`;
}

/**
 * Bottom sheet for a tapped marker on the resident map (SPEC §6.2). Shows the City's public
 * schedule (month + predicted cost) and, on a report you're on, an "Update from the City" banner.
 * Truly non-modal: no overlay, no focus trap, nothing hidden from screen readers, and the map
 * above it stays pannable and zoomable (vaul always runs its Radix dialog as modal, which set
 * body pointer-events: none and aria-hidden on the map, so this sheet uses motion instead).
 * Tapping another marker swaps the content. Capped at ~60% of the screen so ≥ 40% of the map shows;
 * anything taller scrolls inside the sheet.
 */
export function MarkerSheet({
  marker,
  onJoin,
  onOpenChange,
  roomy = true,
  short = false,
  onHeight,
}: {
  marker: Report | undefined;
  onJoin: () => void;
  onOpenChange: (open: boolean) => void;
  /** Tall screens (≥ 700 px of map) also show the verify buttons in the compact sheet. */
  roomy?: boolean | undefined;
  /** Short screens (< 700 px of map): "More" moves into the header, "Open in Maps" waits for expand. */
  short?: boolean | undefined;
  /** The sheet's height in px (0 when closed), so the map keeps the selected marker above it. */
  onHeight?: ((h: number) => void) | undefined;
}) {
  const m = marker;
  const sheetRef = useRef<HTMLElement>(null);
  const open = !!m;
  useEffect(() => {
    const el = sheetRef.current;
    if (!open || !el || !onHeight) return;
    const ro = new ResizeObserver(() => onHeight(Math.round(el.offsetHeight)));
    ro.observe(el);
    return () => {
      ro.disconnect();
      onHeight(0);
    };
  }, [open, onHeight]);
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
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const titleId = useId();
  const descId = useId();
  // Escape closes it from anywhere, unless a menu or another dialog is handling Escape.
  useEffect(() => {
    if (!m) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="menu"], [role="alertdialog"], [aria-modal="true"]')) return;
      onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [m, onOpenChange]);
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
    <AnimatePresence>
      {m ? (
        <motion.section
          key="marker-sheet"
          ref={sheetRef}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          aria-describedby={descId}
          initial={reduce ? false : { y: "100%" }}
          animate={{ y: 0 }}
          exit={reduce ? { opacity: 0 } : { y: "100%" }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 38 }}
          drag="y"
          dragListener={false}
          dragControls={drag}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0.08, bottom: 0.7 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 90 || info.velocity.y > 700) onOpenChange(false);
            else if (info.offset.y < -32) setExpanded(true);
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[480px] flex-col rounded-t-sheet bg-card shadow-float",
            expanded ? "max-h-[70%]" : "max-h-[40%]",
          )}
        >
          {/* Drag handle: down to close, up to expand. */}
          <div
            aria-hidden="true"
            onPointerDown={(e) => drag.start(e)}
            className="flex h-4 shrink-0 cursor-grab touch-none items-center justify-center"
          >
            <span className="h-1.5 w-10 rounded-full bg-hairline" />
          </div>
          <div
            className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onPointerDown={(e) => {
              dragFrom.current = e.clientY;
            }}
            onPointerUp={(e) => {
              // A short swipe up on the content expands; the handle drags down to close.
              if (dragFrom.current !== null && dragFrom.current - e.clientY > 32) setExpanded(true);
              dragFrom.current = null;
            }}
          >
            <div className="flex gap-3">
              <DemoPhoto
                photo={m.photo ?? "tilePothole"}
                showLabel={false}
                className={cn("shrink-0 rounded-tile", short && !expanded ? "size-12" : "size-14")}
              />
              <div className="min-w-0 flex-1">
                <h2 id={titleId} ref={titleRef} tabIndex={-1} className={cn("truncate text-ink outline-none", short && !expanded ? "text-body-strong" : "text-title-2")}>
                  {m.title}
                </h2>
                <p id={descId} className="mt-0.5 truncate text-caption text-steel">
                  {m.address}
                </p>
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
              <button
                type="button"
                aria-label="Close"
                onClick={() => onOpenChange(false)}
                className="-mt-1 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-steel hover:bg-muted"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <CityUpdateBanner reportId={m.id} className="mt-3" />

            {scheduled ? (
              <p className="mt-3 rounded-card bg-sky px-3.5 py-2.5 text-body-strong text-ink">
                {scheduledLine(scheduled)}
              </p>
            ) : null}

            {count > 0 ? (
              <div
                className={cn(
                  "flex items-center gap-3 rounded-card bg-marigold-tint px-3.5",
                  short && !expanded ? "mt-2 py-1" : "mt-2.5 py-1.5",
                )}
              >
                <NeighborStack people={people} total={count} size={short && !expanded ? 24 : 28} sentence={false} />
                <p className="text-body-strong leading-tight text-balance text-ink">
                  {withYou
                    ? others
                      ? `You and ${others} neighbors are on this`
                      : "You reported this"
                    : `${count} neighbors are on this`}
                </p>
              </div>
            ) : null}

            <div className="mt-2.5 grid gap-2">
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
                  <StatusTracker {...trackerProps(m)} className="mt-4" />
                )}
                {m.kind === "road_work" || verifyInCompact ? null : (
                  <div className="mt-3">
                    <VerifyButtons reportId={m.id} at={m} buttonClassName="h-12" />
                  </div>
                )}
                {/* The conversation lives on the full report; the sheet shows the latest message only. */}
                {m.kind === "road_work" ? null : (
                  <div className="mt-3">
                    <ThreadPreview reportId={m.id} />
                  </div>
                )}
              </>
            ) : null}

            <div className={cn("mt-1.5 grid grid-cols-2 gap-2", short && !expanded && "hidden")}>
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
        </motion.section>
      ) : null}
    </AnimatePresence>
  );
}
