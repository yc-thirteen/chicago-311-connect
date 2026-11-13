import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Camera, MapPin } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { HYDE_PARK_MARKERS, type DemoMarker, type ReportStatus } from "@/lib/demo-content";
import { categoryFor } from "@/lib/report-categories";
import { addMyReport, simulatedSrNumber, useMyReports } from "@/lib/my-reports";
import { ReportMap } from "@/components/fix311/ReportMap";
import { MarkerSheet } from "@/components/fix311/MarkerSheet";
import { DemoPhoto } from "@/components/fix311/DemoPhoto";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { STATUS_LABEL } from "@/components/fix311/MapMarker";

type Search = { r?: string };

export const Route = createFileRoute("/resident/")({
  validateSearch: (s: Record<string, unknown>): Search => (typeof s["r"] === "string" ? { r: s["r"] } : {}),
  head: () => ({
    meta: [
      { title: "Your block — Fix311" },
      { name: "description", content: "See what neighbors reported near you and report a problem in seconds." },
      { property: "og:title", content: "Your block — Fix311" },
      { property: "og:description", content: "See what neighbors reported near you and report a problem in seconds." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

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
      <span aria-hidden="true" className={cn("size-2 rounded-full", m.hazard ? "bg-flag-blue" : DOT[m.status])} />
      {m.hazard ? `Hazard, ${m.age}` : `${STATUS_LABEL[m.status]}, ${m.age}`}
    </span>
  );
}

function ReportRow({ m, onOpen, mine }: { m: DemoMarker; onOpen: () => void; mine?: boolean }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-tile py-2 text-left">
        <DemoPhoto photo={m.photo ?? "tilePothole"} showLabel={false} className="size-14 shrink-0 rounded-tile" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body-strong text-ink">{m.title}</span>
          <span className="block truncate text-caption text-steel">{m.address}</span>
          <span className="mt-0.5 block">
            <StatusPill m={m} />
          </span>
        </span>
        {m.neighbors > 0 ? (
          <span className={cn("shrink-0 rounded-chip px-2 py-1 text-caption font-semibold", mine ? "bg-marigold-tint text-marigold-ink" : "bg-muted text-ink")}>
            +{m.neighbors}
          </span>
        ) : null}
      </button>
    </li>
  );
}

function Home() {
  const { r } = Route.useSearch();
  const navigate = useNavigate({ from: "/resident/" });
  const mine = useMyReports();
  const [selected, setSelected] = useState<string | null>(r ?? null);

  // Merge this device's reports into the map: +1s bump their parent, new reports get a marker.
  const { markers, myIds, joinedIds } = useMemo(() => {
    const joined = new Set(mine.filter((x) => x.kind === "plus_one" && x.parentId).map((x) => x.parentId!));
    const base = HYDE_PARK_MARKERS.map((m) => (joined.has(m.id) ? { ...m, neighbors: m.neighbors + 1 } : m));
    const own: DemoMarker[] = mine
      .filter((x) => x.kind === "new")
      .map((x) => ({
        id: x.id,
        category: x.category,
        status: "reported",
        lat: x.lat,
        lng: x.lng,
        age: "now",
        title: x.title,
        address: x.address,
        neighbors: 0,
        ...(x.hazard ? { hazard: true } : {}),
        photo: categoryFor(x.category)?.photo ?? "tilePothole",
      }));
    return { markers: [...own, ...base], myIds: new Set(own.map((m) => m.id)), joinedIds: joined };
  }, [mine]);

  const myList = markers.filter((m) => myIds.has(m.id) || joinedIds.has(m.id));
  const nearList = markers.filter((m) => !myIds.has(m.id) && !joinedIds.has(m.id)).slice(0, 5);
  const active = markers.find((m) => m.id === selected);

  const select = (id: string | null) => {
    setSelected(id);
    void navigate({ search: id ? { r: id } : {}, replace: true });
  };

  return (
    <main className="flex flex-1 flex-col pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <div className="relative h-[52dvh] min-h-[340px] w-full">
        <ReportMap className="size-full" markers={markers} selectedId={selected} onSelect={select} />
        <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-chip bg-white px-3 py-1.5 text-caption font-semibold text-ink shadow-float">
          <MapPin className="size-3.5 text-lake" aria-hidden="true" />
          Hyde Park
        </span>
      </div>

      <div className="px-4 pt-5">
        {myList.length ? (
          <section aria-labelledby="mine-h" className="mb-6">
            <h2 id="mine-h" className="text-title-2 text-ink">
              My reports
            </h2>
            <ul className="mt-2 divide-y divide-hairline">
              {myList.map((m) => (
                <ReportRow key={m.id} m={m} mine onOpen={() => select(m.id)} />
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="near-h">
          <div className="flex items-center justify-between gap-2">
            <h2 id="near-h" className="text-title-2 text-ink">
              Near you
            </h2>
            <HonestyTag kind="simulated" />
          </div>
          <ul className="mt-2 divide-y divide-hairline">
            {nearList.map((m) => (
              <ReportRow key={m.id} m={m} onOpen={() => select(m.id)} />
            ))}
          </ul>
        </section>
      </div>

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
        mine={!!active && myIds.has(active.id)}
        joined={!!active && joinedIds.has(active.id)}
        onOpenChange={(open) => !open && select(null)}
        onJoin={() => {
          if (!active) return;
          addMyReport({
            id: crypto.randomUUID(),
            parentId: active.id,
            kind: "plus_one",
            category: active.category,
            title: active.title,
            address: active.address,
            lat: active.lat,
            lng: active.lng,
            srNumber: simulatedSrNumber(),
            neighbors: active.neighbors + 1,
            createdAt: Date.now(),
          });
          toast(`You're on it with ${active.neighbors} neighbors`);
        }}
      />
    </main>
  );
}
