import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DEMO_POINT } from "@/lib/config";
import type { Category, DemoMarker, ReportStatus } from "@/lib/demo-content";
import { distanceM } from "@/lib/geo";
import { addPlusOne, useReports } from "@/lib/reports-store";
import { ReportMap } from "@/components/fix311/ReportMap";
import { MarkerSheet } from "@/components/fix311/MarkerSheet";
import { HeadsUpCard } from "@/components/fix311/HeadsUpCard";
import { DemoPhoto } from "@/components/fix311/DemoPhoto";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { STATUS_LABEL } from "@/components/fix311/MapMarker";

type Search = { r?: string };

export const Route = createFileRoute("/resident/")({
  validateSearch: (s: Record<string, unknown>): Search =>
    typeof s["r"] === "string" ? { r: s["r"] } : {},
  head: () => ({
    meta: [
      { title: "Your block — Fix311" },
      {
        name: "description",
        content: "See problems near you, avoid damaged roads, and report one in seconds.",
      },
      { property: "og:title", content: "Your block — Fix311" },
      {
        property: "og:description",
        content: "See problems near you, avoid damaged roads, and report one in seconds.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

// Resident filter chips (SPEC §6.2).
const FILTERS: { key: string; label: string; cats: Category[] | null }[] = [
  { key: "all", label: "All", cats: null },
  { key: "road", label: "Road problems", cats: ["pothole", "sidewalk"] },
  { key: "lights", label: "Lights", cats: ["streetlight"] },
  { key: "trash", label: "Trash and rats", cats: ["trash", "rodents"] },
  { key: "hazards", label: "Hazards", cats: ["ice", "snow", "flooding", "tree"] },
];

const DOT: Record<ReportStatus, string> = {
  reported: "bg-flag-red",
  crew_assigned: "bg-ink",
  city_complete: "bg-flag-blue",
  verified_fixed: "bg-fixed-green",
  disputed: "bg-flag-red",
};

function StatusPill({ m }: { m: DemoMarker }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink">
      <span
        aria-hidden="true"
        className={cn("size-2 rounded-full", m.hazard ? "bg-flag-blue" : DOT[m.status])}
      />
      {m.hazard ? `Hazard, ${m.age}` : `${STATUS_LABEL[m.status]}, ${m.age}`}
    </span>
  );
}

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

function Home() {
  const { r } = Route.useSearch();
  const navigate = useNavigate({ from: "/resident/" });
  const reports = useReports();
  const here = useHere();
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<string | null>(r ?? null);
  useEffect(() => setSelected(r ?? null), [r]);

  const cats = FILTERS.find((f) => f.key === filter)?.cats ?? null;
  const visible = cats ? reports.filter((m) => cats.includes(m.category)) : reports;
  const mine = reports.filter((m) => m.mine || m.joined);
  const active = reports.find((m) => m.id === selected);

  const select = (id: string | null) => {
    setSelected(id);
    void navigate({ search: id ? { r: id } : {}, replace: true });
  };

  return (
    <main className="flex flex-1 flex-col">
      {/* The map is the home screen: full height under the header (inside the 800 px frame on desktop). */}
      <div className="relative h-[calc(100dvh-3.5rem)] min-h-[520px] w-full md:h-[744px] md:min-h-0">
        <ReportMap
          mode="resident"
          className="size-full"
          categories={cats ?? undefined}
          selectedId={selected}
          onSelect={select}
          padding={{ top: 50, bottom: 290 }}
        />

        <div
          className="absolute inset-x-0 top-3 z-20 overflow-x-auto px-3 [scrollbar-width:none]"
          role="toolbar"
          aria-label="Filter the map"
        >
          <div className="flex w-max gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  "h-9 rounded-chip px-3.5 text-caption font-semibold whitespace-nowrap shadow-float",
                  filter === f.key ? "bg-ink text-white" : "bg-white text-ink",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <HeadsUpCard
          reports={visible}
          from={here}
          onPick={select}
          className="absolute inset-x-3 bottom-[88px] z-20"
        />
      </div>

      {mine.length ? (
        <section
          aria-labelledby="mine-h"
          className="px-4 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="mine-h" className="text-title-2 text-ink">
              My reports
            </h2>
            <HonestyTag kind="simulated" />
          </div>
          <ul className="mt-2 divide-y divide-hairline">
            {mine.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => select(m.id)}
                  className="flex w-full items-center gap-3 rounded-tile py-2 text-left"
                >
                  <DemoPhoto
                    photo={m.photo ?? "tilePothole"}
                    showLabel={false}
                    className="size-14 shrink-0 rounded-tile"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body-strong text-ink">{m.title}</span>
                    <span className="block truncate text-caption text-steel">{m.address}</span>
                    <span className="mt-0.5 block">
                      <StatusPill m={m} />
                    </span>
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
      ) : null}

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button asChild size="lg" className="pointer-events-auto shadow-float">
          <Link to="/resident/report">
            <Camera aria-hidden="true" />
            Report a problem
          </Link>
        </Button>
      </div>

      <MarkerSheet
        marker={active}
        onOpenChange={(open) => !open && select(null)}
        onJoin={() => {
          if (!active) return;
          // A +1 joins the existing report: no AI call (SPEC §12.1).
          addPlusOne(active.id);
          toast(`You're on it with ${active.neighbors} neighbors`);
        }}
      />
    </main>
  );
}
