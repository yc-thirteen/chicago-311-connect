import { useEffect, useMemo, useState, type ReactNode } from "react";
import { animate, motion, useDragControls, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DemoMarker } from "@/lib/demo-content";
import { distanceM, formatDistance } from "@/lib/geo";
import { DemoPhoto } from "./DemoPhoto";

/** How a road issue reads to a resident trying to avoid it. */
export function headsUpText(m: DemoMarker) {
  if (m.kind === "road_work") {
    const stretch = m.address.includes(",")
      ? m.address.slice(m.address.indexOf(",") + 2)
      : m.address;
    return `${m.title}, ${stretch}${m.until ? `, until ${m.until}` : ""}`;
  }
  if (m.hazard) return `${m.title} at ${m.address}, ${m.age}`;
  return `${m.title} at ${m.address}`;
}

function LineSwatch({ m }: { m: DemoMarker }) {
  const work = m.kind === "road_work" || m.status === "crew_assigned";
  const ice = !work && (m.hazard || m.category === "ice" || m.category === "snow");
  return (
    <span
      aria-hidden="true"
      className={cn("h-1.5 w-5 shrink-0 rounded-full", work ? "bg-ink" : ice ? "" : "bg-flag-red")}
      style={
        ice
          ? { background: "repeating-linear-gradient(90deg, #41B6E6 0 5px, transparent 5px 8px)" }
          : undefined
      }
    />
  );
}

/** Road issues (reports with a block segment), nearest first. */
export function roadIssuesNear(reports: DemoMarker[], from: { lat: number; lng: number }) {
  return reports
    .filter((r) => r.segment && r.status !== "verified_fixed")
    .map((r) => ({ r, d: distanceM(from, r) }))
    .sort((a, b) => a.d - b.d);
}

export type SheetSnap = "peek" | "half" | "full";

/** env(safe-area-inset-bottom) in px (0 off iPhone), so the peek bar clears the home indicator. */
function useSafeBottom() {
  const [px, setPx] = useState(0);
  useEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;bottom:0;height:0;padding-bottom:env(safe-area-inset-bottom);visibility:hidden";
    document.body.appendChild(probe);
    setPx(parseFloat(getComputedStyle(probe).paddingBottom) || 0);
    probe.remove();
  }, []);
  return px;
}

const PEEK = 64;
const ROW = 48; // ≥ 44 px tap target; 3 rows at "half" keep the map ≥ 60% visible
const DOCK_GAP = 10; // between the Report button and the sheet's top edge
const BUTTON = 56;
const TOP_CLEAR = 68; // keeps the location chip and Filter button visible at "full"
/**
 * "half" may cover at most this share of the map (sheet + Report button). 0.36, not 0.4, because
 * the location chip and Filter button also sit over the map, and ≥ 60% must stay visible.
 */
const HALF_MAX_SHARE = 0.36;

function IssueRow({ r, d, onPick }: { r: DemoMarker; d: number; onPick: (id: string) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(r.id)}
        className="flex min-h-[48px] w-full items-center gap-3 px-4 py-0.5 text-left hover:bg-muted/60"
      >
        <DemoPhoto
          photo={r.photo ?? "tilePothole"}
          showLabel={false}
          className="size-10 shrink-0 rounded-input"
        />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-caption leading-snug font-semibold text-ink">
            {headsUpText(r)}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-steel">
            <LineSwatch m={r} />
            {formatDistance(d)} away
          </span>
        </span>
      </button>
    </li>
  );
}

/**
 * "Heads up near you" as a bottom sheet docked over the map (SPEC §6.2), with the "Report a
 * problem" button riding on its top edge so the sheet can never cover it.
 * Snaps: peek (64 px bar), half (the 3 nearest), full (everything + your reports).
 * Drag the bar, or tap it, to change snap. Unseen "Update from the City" replies on your reports
 * show as a small lake pill in the bar (no extra floating element); tapping it opens that report. Built on motion rather than vaul: vaul computes snap
 * offsets from window.innerHeight, which is wrong inside the desktop phone frame.
 */
export function HeadsUpSheet({
  reports,
  from,
  onPick,
  snap,
  onSnap,
  hidden,
  containerHeight,
  action,
  extra,
  updates,
  onVisibleHeight,
}: {
  reports: DemoMarker[];
  from: { lat: number; lng: number };
  onPick: (id: string) => void;
  snap: SheetSnap;
  onSnap: (s: SheetSnap) => void;
  /** Slide fully away (e.g. while a marker's sheet is open). */
  hidden: boolean;
  containerHeight: number;
  /** The Report button. */
  action: ReactNode;
  /** Shown at the bottom of the full list (e.g. "Your reports"). */
  extra?: ReactNode;
  /** Unseen City updates on reports this device is on, and how to open the newest one. */
  updates?: { count: number; onOpen: () => void } | undefined;
  /** Height of the docked UI (sheet + button), so the map can lift its attribution. */
  onVisibleHeight?: ((px: number) => void) | undefined;
}) {
  const reduce = useReducedMotion();
  const safe = useSafeBottom();
  const rows = useMemo(() => roadIssuesNear(reports, from), [reports, from]);
  const n = rows.length;
  // In "full" the Report button docks inside the sheet's footer, so the sheet can use that space.
  const fullH = Math.max(PEEK + ROW * 3, containerHeight - TOP_CLEAR);
  // "half" shows as many of the 3 nearest as fit while the map stays ≥ 60% visible.
  const fitRows = containerHeight
    ? Math.floor((containerHeight * HALF_MAX_SHARE - BUTTON - DOCK_GAP - PEEK - 4) / ROW)
    : 3;
  const halfRows = Math.max(1, Math.min(n, 3, fitRows));
  const halfH = Math.min(fullH, PEEK + ROW * halfRows + 4);
  const heights: Record<SheetSnap, number> = { peek: PEEK + safe, half: halfH + safe, full: fullH };
  const target = hidden ? -(BUTTON + DOCK_GAP + 24) : heights[snap];
  const offset = (h: number) => fullH - h; // translateY that leaves `h` px of sheet visible

  const y = useMotionValue(offset(target));
  useEffect(() => {
    const to = offset(target);
    if (reduce) {
      y.set(to);
      return undefined;
    }
    const a = animate(y, to, { type: "spring", stiffness: 420, damping: 40 });
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, fullH, reduce]);

  const visible = useTransform(y, (v) => Math.max(0, fullH - v));
  const chevron = useTransform(visible, [PEEK, Math.max(PEEK + 1, halfH)], [0, 180]);
  useEffect(() => {
    if (!onVisibleHeight) return;
    onVisibleHeight(Math.max(0, target) + (snap === "full" ? 0 : BUTTON + DOCK_GAP));
  }, [target, snap, onVisibleHeight]);

  const controls = useDragControls();
  const settle = (velocityY: number) => {
    const h = fullH - y.get() - velocityY * 0.18; // project a flick
    const order: SheetSnap[] = ["peek", "half", "full"];
    const best = order.reduce((a, b) => (Math.abs(heights[b] - h) < Math.abs(heights[a] - h) ? b : a));
    if (best === snap) {
      // Same snap: spring back to it.
      animate(y, offset(heights[best]), { type: "spring", stiffness: 420, damping: 40 });
    }
    onSnap(best);
  };

  const cycle = () => onSnap(snap === "peek" ? "half" : "peek");

  // Escape collapses an open list (menus and dialogs handle their own Escape first).
  useEffect(() => {
    if (snap === "peek" || hidden) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      onSnap("peek");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [snap, hidden, onSnap]);
  const peekLabel = n
    ? `${n} road ${n === 1 ? "problem" : "problems"} near you`
    : "No road problems near you";

  return (
    <motion.section
      aria-label="Heads up near you"
      className="absolute inset-x-0 bottom-0 z-20 flex flex-col"
      style={{ height: fullH, y }}
      drag="y"
      dragControls={controls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: offset(PEEK + safe) }}
      dragElastic={0.06}
      dragMomentum={false}
      onDragEnd={(_, info) => settle(info.velocity.y)}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
    >
      {/* The Report button rides on the sheet's top edge; in "full" it docks in the footer instead. */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 px-4 transition-opacity duration-150",
          snap === "full" && "opacity-0",
        )}
        style={{ bottom: `calc(100% + ${DOCK_GAP}px)` }}
        aria-hidden={snap === "full" || undefined}
        inert={snap === "full" || undefined}
      >
        <div className={cn(snap !== "full" && "pointer-events-auto")}>{action}</div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-sheet bg-card shadow-float">
        {/* The bar is the drag handle; its buttons are siblings (no nested interactive elements). */}
        <div
          onPointerDown={(e) => controls.start(e)}
          className="relative flex h-16 shrink-0 touch-none items-center gap-1 pr-2 pl-4"
        >
          <span aria-hidden="true" className="absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-hairline" />
          <button
            type="button"
            onClick={cycle}
            aria-expanded={snap !== "peek"}
            className="flex h-full min-w-0 flex-1 items-center gap-3 text-left"
          >
            <span aria-hidden="true" className="flex shrink-0 flex-col gap-[3px]">
              <span className="h-[3px] w-4 rounded-full bg-flag-red" />
              <span className="h-[3px] w-4 rounded-full bg-ink" />
              <span
                className="h-[3px] w-4 rounded-full"
                style={{ background: "repeating-linear-gradient(90deg, #41B6E6 0 4px, transparent 4px 6px)" }}
              />
            </span>
            <span className="min-w-0 flex-1 truncate text-body-strong text-ink">{peekLabel}</span>
          </button>
          {updates && updates.count > 0 ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={updates.onOpen}
              aria-label={`${updates.count} new ${updates.count === 1 ? "update" : "updates"} from the City. Open`}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-caption font-semibold text-lake hover:bg-sky"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-lake px-1 text-[11px] leading-none font-extrabold text-white"
              >
                {updates.count > 9 ? "9+" : updates.count.toLocaleString("en-US")}
              </span>
              {updates.count === 1 ? "Update" : "Updates"}
            </button>
          ) : null}
          {snap === "half" && n > halfRows ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onSnap("full")}
              className="inline-flex h-11 shrink-0 items-center rounded-full px-3 text-caption font-semibold text-lake hover:bg-sky"
            >
              See all
            </button>
          ) : null}
          {snap === "full" ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onSnap("peek")}
              className="inline-flex h-11 shrink-0 items-center rounded-full px-3 text-caption font-semibold text-lake hover:bg-sky"
            >
              Back to map
            </button>
          ) : null}
          <motion.button
            type="button"
            hidden={snap === "full"}
            onClick={cycle}
            aria-label={snap === "peek" ? "Show road problems near you" : "Hide the list"}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-steel hover:bg-muted"
            style={{ rotate: chevron }}
          >
            <ChevronUp className="size-5" aria-hidden="true" />
          </motion.button>
        </div>

        {/* Collapsed: the rows sit below the screen, so keep them out of Tab order too. */}
        <div
          className={cn("min-h-0 flex-1", snap === "full" ? "overflow-y-auto overscroll-contain" : "overflow-hidden")}
          inert={snap === "peek" || undefined}
        >
          <ul className="divide-y divide-hairline border-t border-hairline">
            {(snap === "full" ? rows : rows.slice(0, halfRows)).map(({ r, d }) => (
              <IssueRow key={r.id} r={r} d={d} onPick={onPick} />
            ))}
          </ul>
          {snap === "full" ? <div className="pb-4">{extra}</div> : null}
        </div>
        {snap === "full" ? (
          <div className="shrink-0 border-t border-hairline bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {action}
          </div>
        ) : null}
      </div>
    </motion.section>
  );
}
