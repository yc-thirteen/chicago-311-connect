import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Landmark } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { HYDE_PARK_MARKERS, NEIGHBORS, YOU, type DemoMarker } from "@/lib/demo-content";
import { categoryFor } from "@/lib/report-categories";
import { useMyReports } from "@/lib/my-reports";
import { scheduledBlockFor, useWardPlan } from "@/lib/ward-plan";
import { DemoPhoto } from "@/components/fix311/DemoPhoto";
import { StatusTracker } from "@/components/fix311/StatusTracker";
import { NeighborStack } from "@/components/fix311/NeighborStack";
import { BeforeAfter } from "@/components/fix311/BeforeAfter";
import { ActivityTimeline } from "@/components/fix311/ActivityTimeline";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { CityReply } from "@/components/fix311/CityReply";
import { STATUS_LABEL } from "@/components/fix311/MapMarker";

export const Route = createFileRoute("/resident/r/$id")({
  head: () => ({
    meta: [
      { title: "Your report — Fix311" },
      { name: "description", content: "Follow a report from sent to fixed, together with your neighbors." },
      { property: "og:title", content: "Your report — Fix311" },
      { property: "og:description", content: "Follow a report from sent to fixed, together with your neighbors." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Tracker,
});

const STEP = { reported: 0, crew_assigned: 1, city_complete: 2, verified_fixed: 3, disputed: 2 } as const;
const DATES: Record<DemoMarker["status"], string[]> = {
  reported: ["Today"],
  crew_assigned: ["Nov 7", "Nov 10"],
  city_complete: ["Nov 4", "Nov 8", "Nov 11"],
  verified_fixed: ["Oct 22", "Oct 27", "Nov 2", "Nov 3"],
  disputed: ["Oct 20", "Oct 28", "Nov 2", "Nov 9"],
};
const VERIFY_RADIUS_M = 75;
const PETITION_THRESHOLD = 8;

function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  return Math.hypot((a.lat - b.lat) * 111_000, (a.lng - b.lng) * 83_000);
}

/** Verify with a photo (required) taken within 75 m of the report (SPEC §4.4). */
function VerifyButtons({ m, onDone }: { m: DemoMarker; onDone: (v: "fixed" | "still_broken") => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [verdict, setVerdict] = useState<"fixed" | "still_broken" | null>(null);
  const open = (v: "fixed" | "still_broken") => {
    setVerdict(v);
    input.current?.click();
  };
  const accept = () => {
    if (!verdict) return;
    if (!("geolocation" in navigator)) return onDone(verdict);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const d = distanceM({ lat: p.coords.latitude, lng: p.coords.longitude }, m);
        if (d > VERIFY_RADIUS_M) toast("Get closer to check it", { description: `You're ${Math.round(d)} m away. Photos must be taken within ${VERIFY_RADIUS_M} m.` });
        else onDone(verdict);
      },
      // No location permission: accept for the demo, the server re-checks in production.
      () => onDone(verdict),
      { enableHighAccuracy: true, timeout: 5000 },
    );
  };
  return (
    <>
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => e.target.files?.[0] && accept()} />
      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" variant="outline" className="text-flag-red" onClick={() => open("still_broken")}>
          Still broken
        </Button>
        <Button size="lg" variant="outline" onClick={() => open("fixed")}>
          It's fixed
        </Button>
      </div>
      <p className="mt-2 text-center text-caption text-steel">Both open your camera. A photo is required.</p>
    </>
  );
}

function Tracker() {
  const { id } = Route.useParams();
  const mine = useMyReports();
  const plan = useWardPlan();
  const [verified, setVerified] = useState<"fixed" | "still_broken" | null>(null);
  const [signed, setSigned] = useState(false);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [id]);

  const own = mine.find((r) => r.id === id && r.kind === "new");
  const joined = mine.some((r) => r.parentId === id);
  const m: DemoMarker | undefined =
    HYDE_PARK_MARKERS.find((x) => x.id === id) ??
    (own
      ? {
          id: own.id,
          category: own.category,
          status: "reported",
          lat: own.lat,
          lng: own.lng,
          age: "now",
          title: own.title,
          address: own.address,
          neighbors: 0,
          photo: categoryFor(own.category)?.photo ?? "tilePothole",
        }
      : undefined);

  if (!m) {
    return (
      <main className="flex flex-1 flex-col items-start gap-3 px-4 py-10">
        <h1 className="text-title-1 text-ink">We can't find that report</h1>
        <p className="text-body text-steel">It may have been made on another phone. Reports live on the device for now.</p>
        <Button asChild>
          <Link to="/resident">Back to the map</Link>
        </Button>
      </main>
    );
  }

  // Funding schedules the repair; residents see status only, never dollar amounts.
  const scheduled = scheduledBlockFor(plan, m.id);
  const isHero = m.id === "m1";
  const neighbors = m.neighbors + (joined ? 1 : 0);
  const people = joined || own ? [...NEIGHBORS.slice(0, Math.min(Math.max(neighbors - 1, 0), 4)), YOU] : NEIGHBORS.slice(0, Math.min(neighbors, 4));
  const canVerify = m.status === "city_complete" || m.status === "disputed";
  const petition = m.status === "disputed" ? Math.min(neighbors + (signed ? 1 : 0), PETITION_THRESHOLD) : null;

  return (
    <main className="flex flex-1 flex-col pb-10">
      <div className="relative">
        <DemoPhoto photo={m.photo ?? "tilePothole"} className="h-56 w-full" />
        <Button asChild variant="secondary" size="icon" className="absolute top-3 left-3 bg-white/95 shadow-float">
          <Link to="/resident" search={{ r: m.id }} aria-label="Back to the map">
            <ArrowLeft />
          </Link>
        </Button>
        <HonestyTag kind="simulated" className="absolute top-4 right-3" />
      </div>

      <div className="space-y-5 px-4 pt-4">
        <div>
          <h1 className="text-title-1 text-balance text-ink">{m.title}</h1>
          <p className="mt-0.5 text-body text-steel">{m.address}</p>
          <p className="mt-1 text-caption font-semibold text-ink">{m.hazard ? `Hazard, ${m.age}` : STATUS_LABEL[m.status]}</p>
        </div>

        {scheduled ? (
          <div className="space-y-3">
            <div className="flex gap-3 rounded-card bg-sky p-3.5">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-lake text-white" aria-hidden="true">
                <Landmark className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body-strong text-ink">Your ward scheduled this repair for {scheduled.draft.month}</p>
                <p className="text-caption text-steel">
                  {scheduled.draft.treatmentLabel}, {scheduled.draft.daysOnSite} {scheduled.draft.daysOnSite === 1 ? "day" : "days"} on site
                </p>
              </div>
              <HonestyTag kind="simulated" />
            </div>
            {isHero ? null : (
              <CityReply
                time="Today"
                message={`We funded a full fix for this block. The crew is scheduled for ${scheduled.draft.month}. Thanks for the photos.`}
              />
            )}
          </div>
        ) : null}

        {neighbors > 0 ? (
          <div className="flex items-center gap-3 rounded-card bg-marigold-tint p-3.5">
            <NeighborStack people={people} total={neighbors} size={30} sentence={false} />
            <p className="text-body-strong leading-tight text-balance text-ink">
              {joined ? `You and ${neighbors - 1} neighbors are on this` : `${neighbors} neighbors are on this`}
            </p>
          </div>
        ) : null}

        <div className="rounded-card bg-card p-4 ring-1 ring-hairline ring-inset">
          <StatusTracker step={STEP[m.status]} disputed={m.status === "disputed"} dates={DATES[m.status]} />
        </div>

        {canVerify ? (
          <section aria-labelledby="verify-h" className="space-y-3">
            <h2 id="verify-h" className="text-title-2 text-ink">
              {m.status === "disputed" ? "Neighbors say it's still broken" : "The City says it's done. Is it?"}
            </h2>
            <BeforeAfter disputed={m.status === "disputed"} after={m.status === "disputed" ? "neighbor2" : "potholeAfter"} />
            {verified ? (
              <p className="rounded-card bg-muted px-3.5 py-3 text-body-strong text-ink">
                {verified === "fixed" ? "Thanks. You confirmed it's fixed." : "Thanks. Your still-broken photo is in."}
              </p>
            ) : (
              <VerifyButtons
                m={m}
                onDone={(v) => {
                  setVerified(v);
                  toast(v === "fixed" ? "Confirmed fixed" : "Sent your still-broken photo");
                }}
              />
            )}
          </section>
        ) : (
          <p className="text-body text-steel">We'll ask you to confirm with a photo when the City marks it done.</p>
        )}

        {petition !== null ? (
          <section aria-labelledby="petition-h" className="rounded-card bg-card p-4 ring-1 ring-hairline ring-inset">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="petition-h" className="text-title-2 text-ink">
                Ask the ward to fix it right
              </h2>
              <span className="text-data text-ink">
                {petition} of {PETITION_THRESHOLD}
              </span>
            </div>
            <Progress value={(petition / PETITION_THRESHOLD) * 100} className="mt-3 h-2 bg-marigold-tint [&>div]:bg-marigold" />
            {petition >= PETITION_THRESHOLD ? (
              <p className="mt-3 text-body-strong text-green-ink">Sent to your ward office</p>
            ) : (
              <Button className="mt-3 w-full" disabled={signed} onClick={() => setSigned(true)}>
                {signed ? "You signed" : "Add my name"}
              </Button>
            )}
          </section>
        ) : null}

        {isHero ? (
          <section aria-labelledby="activity-h">
            <h2 id="activity-h" className="mb-3 text-title-2 text-ink">
              What's happened
            </h2>
            <ActivityTimeline
              audience="resident"
              showTitle={false}
              scheduled={
                scheduled
                  ? { month: scheduled.draft.month, treatment: scheduled.draft.treatmentLabel, daysOnSite: scheduled.draft.daysOnSite }
                  : undefined
              }
            />
          </section>
        ) : null}
      </div>
    </main>
  );
}
