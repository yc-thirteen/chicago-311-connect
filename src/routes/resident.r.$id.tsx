import { useEffect, useRef, useState } from "react";
import { CheckCheck } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { NEIGHBORS, YOU, type DemoMarker, type DemoPhotoKey } from "@/lib/demo-content";
import { useReports } from "@/lib/reports-store";
import { VerifyButtons } from "@/components/fix311/VerifyButtons";
import { useScheduledForMarker } from "@/components/fix311/use-scheduled";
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
      {
        name: "description",
        content: "Follow a report from sent to fixed, together with your neighbors.",
      },
      { property: "og:title", content: "Your report — Fix311" },
      {
        property: "og:description",
        content: "Follow a report from sent to fixed, together with your neighbors.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Tracker,
});

const STEP = {
  reported: 0,
  crew_assigned: 1,
  city_complete: 2,
  verified_fixed: 3,
  disputed: 2,
} as const;
const DATES: Record<DemoMarker["status"], string[]> = {
  reported: ["Today"],
  crew_assigned: ["Nov 7", "Nov 10"],
  city_complete: ["Nov 4", "Nov 8", "Nov 11"],
  verified_fixed: ["Oct 22", "Oct 27", "Nov 2", "Nov 3"],
  // The hero: reported Oct 20, open 23 days; City marked it complete Nov 2; neighbors dispute it.
  disputed: ["Oct 20", "Oct 26", "Nov 2", "Nov 9"],
};

/** The "after" photo for a City-complete / fixed report, by category. Missing = show no slider. */
const AFTER: Partial<Record<DemoMarker["category"], DemoPhotoKey>> = {
  pothole: "potholeAfter",
  trash: "trashAfter",
  graffiti: "graffitiAfter",
};

function Tracker() {
  const { id } = Route.useParams();
  const reports = useReports();
  const [verified, setVerified] = useState<"fixed" | "still_broken" | null>(null);
  const [signed, setSigned] = useState(false);
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    // Inside the desktop phone frame the frame's screen scrolls, not the window.
    top.current?.scrollIntoView({ block: "start" });
  }, [id]);

  const m = reports.find((x) => x.id === id);
  const scheduled = useScheduledForMarker(m?.id);

  if (!m) {
    return (
      <main className="flex flex-1 flex-col items-start gap-3 px-4 py-10">
        <h1 className="text-title-1 text-ink">We can't find that report</h1>
        <p className="text-body text-steel">
          It may have been made on another phone. Reports live on the device for now.
        </p>
        <Button asChild>
          <Link to="/resident">Back to the map</Link>
        </Button>
      </main>
    );
  }

  // A published plan schedules the repair; residents see status only, never dollar amounts.
  const isHero = m.id === "m1";
  const joined = m.joined;
  const neighbors = m.neighbors; // includes +1s (reports-store)
  const people =
    joined || m.mine
      ? [...NEIGHBORS.slice(0, Math.min(Math.max(neighbors - 1, 0), 4)), YOU]
      : NEIGHBORS.slice(0, Math.min(neighbors, 4));
  const canVerify = m.status === "city_complete" || m.status === "disputed";
  const after = m.status === "disputed" ? "neighbor2" : AFTER[m.category];
  const petition = m.petition
    ? {
        n: Math.min(m.petition.signatures + (signed ? 1 : 0), m.petition.threshold),
        of: m.petition.threshold,
      }
    : null;

  return (
    <main ref={top} className="flex flex-1 flex-col pb-10">
      <div className="relative">
        <DemoPhoto photo={m.photo ?? "tilePothole"} className="h-56 w-full" />
        <Button
          asChild
          variant="secondary"
          size="icon"
          className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] left-3 bg-white/95 shadow-float"
        >
          <Link to="/resident" search={{ r: m.id }} aria-label="Back to the map">
            <ArrowLeft />
          </Link>
        </Button>
        <HonestyTag kind="simulated" className="absolute top-[calc(1rem+env(safe-area-inset-top))] right-3" />
      </div>

      <div className="space-y-5 px-4 pt-4">
        <div>
          <h1 className="text-title-1 text-balance text-ink">{m.title}</h1>
          <p className="mt-0.5 text-body text-steel">{m.address}</p>
          <p className="mt-1 text-caption font-semibold text-ink">
            {m.hazard ? `Hazard, ${m.age}` : STATUS_LABEL[m.status]}
          </p>
        </div>

        {scheduled ? (
          <div className="space-y-3">
            <div className="flex gap-3 rounded-card bg-sky p-3.5">
              <span
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-lake text-white"
                aria-hidden="true"
              >
                <Landmark className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body-strong text-ink">
                  Your ward scheduled this repair for {scheduled.month}.
                </p>
                <p className="text-caption text-steel">
                  {scheduled.treatmentLabel}, {scheduled.daysOnSite}{" "}
                  {scheduled.daysOnSite === 1 ? "day" : "days"} on site
                </p>
              </div>
              <HonestyTag kind="simulated" />
            </div>
            {isHero ? null : (
              <CityReply
                time="Today"
                message={`Your ward scheduled this repair for ${scheduled.month}.`}
              />
            )}
          </div>
        ) : null}

        {neighbors > 0 ? (
          <div className="flex items-center gap-3 rounded-card bg-marigold-tint p-3.5">
            <NeighborStack people={people} total={neighbors} size={30} sentence={false} />
            <p className="text-body-strong leading-tight text-balance text-ink">
              {joined
                ? `You and ${neighbors - 1} neighbors are on this`
                : `${neighbors} neighbors are on this`}
            </p>
          </div>
        ) : null}

        <div className="rounded-card bg-card p-4 ring-1 ring-hairline ring-inset">
          <StatusTracker
            step={STEP[m.status]}
            disputed={m.status === "disputed"}
            dates={DATES[m.status]}
          />
        </div>

        {canVerify ? (
          <section aria-labelledby="verify-h" className="space-y-3">
            <h2 id="verify-h" className="text-title-2 text-ink">
              {m.status === "disputed"
                ? "Neighbors say it's still broken"
                : "The City says it's done. Is it?"}
            </h2>
            {after ? (
              <BeforeAfter
                before={m.photo ?? "tilePothole"}
                after={after}
                disputed={m.status === "disputed"}
                afterLabel="City says done"
              />
            ) : (
              <div className="relative overflow-hidden rounded-card">
                <DemoPhoto photo={m.photo ?? "tilePothole"} className="aspect-[4/3] w-full" />
                <span className="absolute right-3 bottom-3 rounded-chip bg-white/95 px-2 py-1 text-caption font-semibold text-ink">
                  City says done
                </span>
              </div>
            )}
            {/* The photo goes to verify-photo: the vote counts either way; the AI check shows with an AiChip. */}
            <VerifyButtons reportId={m.id} at={m} onDone={(v) => setVerified(v)} />
            {verified ? null : (
              <p className="text-center text-caption text-steel">
                Both open your camera. A photo is required.
              </p>
            )}
          </section>
        ) : m.status === "verified_fixed" ? (
          <section aria-labelledby="fixed-h" className="space-y-3">
            <h2 id="fixed-h" className="flex items-center gap-2 text-title-2 text-green-ink">
              <CheckCheck className="size-5" aria-hidden="true" />
              Fixed together
            </h2>
            {AFTER[m.category] ? (
              <BeforeAfter before={m.photo ?? "tilePothole"} after={AFTER[m.category]} />
            ) : null}
          </section>
        ) : (
          <p className="text-body text-steel">
            We'll ask you to confirm with a photo when the City marks it done.
          </p>
        )}

        {petition !== null ? (
          <section
            aria-labelledby="petition-h"
            className="rounded-card bg-card p-4 ring-1 ring-hairline ring-inset"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="petition-h" className="text-title-2 text-ink">
                Ask the ward to fix it right
              </h2>
              <span className="text-data text-ink">
                {petition.n} of {petition.of}
              </span>
            </div>
            {/* Not everyone on a report signs: say who the count is. */}
            <p className="mt-1 text-caption text-steel">
              {petition.n} of {petition.of} neighbors asked for a lasting fix
            </p>
            <Progress
              aria-label={`Petition signatures, ${petition.n} of ${petition.of}`}
              value={(petition.n / petition.of) * 100}
              className="mt-3 h-2 bg-marigold-tint [&>div]:bg-marigold"
            />
            {petition.n >= petition.of ? (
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
              neighbors={m.neighbors}
              scheduled={
                scheduled
                  ? {
                      month: scheduled.month,
                      treatment: scheduled.treatmentLabel,
                      daysOnSite: scheduled.daysOnSite,
                    }
                  : undefined
              }
            />
          </section>
        ) : null}
      </div>
    </main>
  );
}
