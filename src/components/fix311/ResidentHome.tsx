import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Camera, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DEMO_POINT } from "@/lib/config";
import type { Category, DemoMarker, ReportStatus } from "@/lib/demo-content";
import { distanceM } from "@/lib/geo";
import { addPlusOne, useReports } from "@/lib/reports-store";
import { ReportMap } from "./ReportMap";
import { MarkerSheet } from "./MarkerSheet";
import { HeadsUpSheet, type SheetSnap } from "./HeadsUpCard";
import { MapLegend } from "./MapLegend";
import { FilterMenu } from "./FilterMenu";
import { DemoPhoto } from "./DemoPhoto";
import { STATUS_LABEL } from "./MapMarker";
import { useCityUpdates } from "./thread/use-updates";

// Resident filters (SPEC §6.2). An empty selection means "All".
const FILTERS: { value: string; label: string; icon: string; cats: Category[] }[] = [
  { value: "road", label: "Road problems", icon: "/icons/pothole.png", cats: ["pothole", "sidewalk"] },
  { value: "lights", label: "Lights", icon: "/icons/streetlight.png", cats: ["streetlight"] },
  { value: "trash", label: "Trash and rats", icon: "/icons/trash.png", cats: ["trash", "rodents"] },
  { value: "hazards", label: "Hazards", icon: "/icons/ice.png", cats: ["ice", "snow", "flooding", "tree"] },
];

const DOT: Record<ReportStatus, string> = {
  reported: "bg-flag-red",
  crew_assigned: "bg-ink",
  city_complete: "bg-flag-blue",
  verified_fixed: "bg-fixed-green",
  disputed: "bg-flag-red",
};

/** Your location if you're in the demo area, else Harper Center (never blocks the UI). */
function useHere() {
  const [here, setHere] = useState<{ lat: number; lng: number }>(DEMO_POINT);
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        if (distanceM(pos, DEMO_POINT) < 1500) setHere(pos);
      },
      () => {},
      { timeout: 5000, maximumAge: 60_000 },
    );
  }, []);
  return here;
}

/** Height of an element, kept current. */
function useHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setH(e?.contentRect.height ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, h] as const;
}

function MyReports({
  mine,
  updated,
  onPick,
}: {
  mine: DemoMarker[];
  /** Reports with an unseen "Update from the City". */
  updated: ReadonlySet<string>;
  onPick: (id: string) => void;
}) {
  if (!mine.length) return null;
  return (
    <section aria-labelledby="mine-h" className="mt-2 border-t-8 border-muted pt-3">
      <h3 id="mine-h" className="px-4 text-body-strong text-ink">
        Your reports
      </h3>
      <ul className="mt-1 divide-y divide-hairline">
        {mine.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              onClick={() => onPick(m.id)}
              className="flex min-h-[64px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-muted/60"
            >
              <DemoPhoto photo={m.photo ?? "tilePothole"} showLabel={false} className="size-11 shrink-0 rounded-input" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-caption font-semibold text-ink">{m.title}</span>
                {updated.has(m.id) ? (
                  <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-lake">
                    <span aria-hidden="true" className="size-2 rounded-full bg-lake" />
                    Update from the City
                  </span>
                ) : (
                  <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-steel">
                    <span aria-hidden="true" className={cn("size-2 rounded-full", m.hazard ? "bg-flag-blue" : DOT[m.status])} />
                    {m.hazard ? `Hazard, ${m.age}` : `${STATUS_LABEL[m.status]}, ${m.age}`}
                  </span>
                )}
              </span>
              {m.neighbors > 0 ? (
                <span className="shrink-0 rounded-chip bg-marigold-tint px-2 py-1 text-caption font-semibold text-marigold-ink">
                  +{m.neighbors}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The resident home (SPEC §6.2), shared by "/" and "/resident": the map IS the screen.
 * Over the map there are exactly three floating things: the location chip (with the legend's
 * "i" docked inside it), the Filter button, and the bottom dock (Report button riding on the
 * "Heads up near you" sheet). Nothing above the map; the shell's top bar carries the one line.
 * The selected report lives in the URL (?r=) so links and the back button work.
 */
export function ResidentHome() {
  const search = useSearch({ strict: false }) as { r?: string };
  const navigate = useNavigate();
  const reports = useReports();
  const here = useHere();
  const [filters, setFilters] = useState<string[]>([]);
  const [snap, setSnap] = useState<SheetSnap>("peek");
  // Height of the selected report's sheet: the map keeps that marker in view above it.
  const [sheetH, setSheetH] = useState(0);
  const [boxRef, boxH] = useHeight<HTMLDivElement>();
  const selected = search.r ?? null;

  const cats = filters.length ? FILTERS.filter((f) => filters.includes(f.value)).flatMap((f) => f.cats) : null;
  const visible = cats ? reports.filter((m) => cats.includes(m.category)) : reports;
  const updates = useCityUpdates();
  // Your reports: reported, +1'd, voted on or commented on; the ones with a City update first.
  const updated = new Set(updates.byReport.keys());
  const mine = reports
    .filter((m) => m.mine || m.joined || updates.engaged.has(m.id))
    .sort((a, b) => Number(updated.has(b.id)) - Number(updated.has(a.id)));
  const active = reports.find((m) => m.id === selected);

  const select = useCallback(
    (id: string | null) => {
      if (id) setSnap("peek");
      void navigate({
        to: ".",
        search: (prev: Record<string, unknown>) => {
          const { r: _drop, ...rest } = prev;
          return id ? { ...rest, r: id } : rest;
        },
        replace: true,
      } as never);
    },
    [navigate],
  );

  return (
    <main className="relative flex min-h-0 flex-1 flex-col">
      <p className="shrink-0 px-4 pb-2 text-[12px] leading-4 text-steel">One photo. One shared report. Real accountability.</p>
      {/* min-h keeps the dock on screen at 200% zoom; overlays come first in the DOM so Tab
          reaches the location chip, Filter, Report and Heads up before the map's markers. */}
      <div ref={boxRef} className="relative min-h-[300px] flex-1 overflow-hidden">


        {/* 1. Location chip, with the legend's "i" docked inside it */}
        <div className="absolute top-3 left-3 z-20 flex h-11 items-center rounded-full bg-white pr-0.5 pl-3 shadow-float max-[259px]:pl-0.5">
          <MapPin className="size-4 text-lake max-[259px]:hidden" aria-hidden="true" />
          {/* Icon-only on very narrow screens (e.g. 200% zoom) so it never collides with Filter. */}
          <span className="ml-1.5 text-caption font-semibold text-ink max-[259px]:sr-only">Hyde Park</span>
          <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-hairline max-[259px]:hidden" />
          <MapLegend bare opens="down" align="start" />
        </div>

        {/* 2. Filter */}
        <FilterMenu
          options={FILTERS.map(({ value, label, icon }) => ({ value, label, icon }))}
          value={filters}
          onChange={setFilters}
          className="absolute top-3 right-3 z-20"
        />

        {/* 3. Bottom dock: Report button riding on the Heads up sheet */}
        <HeadsUpSheet
          reports={visible}
          from={here}
          onPick={select}
          snap={snap}
          onSnap={setSnap}
          hidden={!!active}
          containerHeight={boxH}
          action={
            <Button asChild size="lg" className="shadow-float">
              <Link to="/resident/report">
                <Camera aria-hidden="true" />
                Report a problem
              </Link>
            </Button>
          }
          extra={<MyReports mine={mine} updated={updated} onPick={select} />}
          updates={
            updates.latest
              ? { count: updates.count, onOpen: () => select(updates.latest!.reportId) }
              : undefined
          }
        />

        {/* The map itself, last in tab order (markers are also reachable from Heads up). */}
        <ReportMap
          mode="resident"
          className="absolute inset-0"
          categories={cats ?? undefined}
          selectedId={selected}
          onSelect={select}
          legend={false}
          padding={{ top: 56, bottom: 150 }}
          focusBottom={active ? sheetH : 0}
          onMoveStart={() => setSnap("peek")}
        />
      </div>

      <MarkerSheet
        marker={active}
        roomy={boxH >= 900}
        short={boxH > 0 && boxH < 760}
        onHeight={setSheetH}
        onOpenChange={(open) => !open && select(null)}
        onJoin={() => {
          if (!active) return;
          // A +1 joins the existing report: no AI call (SPEC §12.1). The sheet's neighbor row
          // flips to "You and N neighbors are on this", so no toast covers the map controls.
          addPlusOne(active.id);
        }}
      />
    </main>
  );
}
