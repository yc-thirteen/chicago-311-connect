import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Mic, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DEMO_POINT } from "@/lib/config";
import { HYDE_PARK_MARKERS, NEIGHBORS, YOU, type ReportStatus } from "@/lib/demo-content";
import { REPORT_CATEGORIES, type ReportCategory } from "@/lib/report-categories";
import { addPlusOne, submitReport, useReports } from "@/lib/reports-store";
import { recordAiCall } from "@/lib/ai/client";
import type { AiCallInfo } from "@/lib/ai/models";
import { findDuplicate, intakeToCategory, readPhoto } from "@/components/fix311/live-intake";
import { distanceM } from "@/lib/geo";
import { checkDuplicate } from "@/server-fns/duplicate.functions";
import { Viewfinder } from "@/components/fix311/Viewfinder";
import { DemoPhoto } from "@/components/fix311/DemoPhoto";
import { AiFieldReveal } from "@/components/fix311/AiFieldReveal";
import { NeighborStack } from "@/components/fix311/NeighborStack";
import { StatusTracker } from "@/components/fix311/StatusTracker";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { SentCheck } from "@/components/fix311/SentCheck";

export const Route = createFileRoute("/resident/report")({
  head: () => ({
    meta: [
      { title: "Report a problem — Fix311" },
      { name: "description", content: "Take a photo. We fill in the 311 request for you." },
      { property: "og:title", content: "Report a problem — Fix311" },
      { property: "og:description", content: "Take a photo. We fill in the 311 request for you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReportFlow,
});

type Step = "what" | "review" | "sent";
type Result = {
  id: string;
  sr: string;
  kind: "new" | "plus_one";
  neighbors: number;
  address: string;
  /** This device was already on the report (reported, +1 or vote): nothing new was added. */
  already?: boolean;
};

// The pothole tile's duplicate is the hero report already on the map (demo marker m1,
// S Woodlawn Ave & E 58th St). Its address and SR number come from the data.
const DUPLICATE_PARENT = "m1";
const HERO = HYDE_PARK_MARKERS.find((m) => m.id === DUPLICATE_PARENT)!;
const DUPLICATE_SR = "SR26-04417390";
const ANALYZE_MS = 900; // cached result; the live call (≤ 8 s, SPEC §12) replaces this later

/** Silent location (SPEC §4.1). Uses the phone's position only if it's near the demo area. */
// Where a brand-new demo report goes when there's no nearby GPS fix: an open spot west of the
// demo pothole, so the two markers don't stack.
const DEMO_NEW_SPOT = {
  lat: 41.79146,
  lng: -87.6014,
  address: "S Ellis Ave & E 57th St",
  gps: false,
};

/**
 * Scroll the flow back to the top. Inside the desktop phone frame the page doesn't scroll, the
 * frame's screen does, so scroll the nearest scrollable ancestor; fall back to the window.
 */
function scrollFlowToTop(from: HTMLElement | null) {
  let el = from?.parentElement ?? null;
  while (el) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight) {
      el.scrollTo({ top: 0 });
      return;
    }
    el = el.parentElement;
  }
  window.scrollTo({ top: 0 });
}

function useReportLocation() {
  const [pos, setPos] = useState<{ lat: number; lng: number; address: string; gps: boolean }>(
    DEMO_NEW_SPOT,
  );
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (distanceM({ lat: p.coords.latitude, lng: p.coords.longitude }, DEMO_POINT) < 1500)
          setPos({
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            address: "Your location",
            gps: true,
          });
      },
      () => {},
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60_000 },
    );
  }, []);
  return pos;
}

const STEP: Record<ReportStatus, 0 | 1 | 2 | 3> = {
  reported: 0,
  crew_assigned: 1,
  city_complete: 2,
  verified_fixed: 3,
  disputed: 2,
};

/** The same faces the marker sheet shows for this report (first four neighbors). */
function facesFor(neighbors: number, withYou: boolean) {
  const others = Math.max(neighbors - (withYou ? 1 : 0), 0);
  return [...NEIGHBORS.slice(0, Math.min(others, 4)), ...(withYou ? [YOU] : [])];
}

/** A crew note for demo tiles (the live intake writes its own); the safety score reads it. */
function tileCrewNote(c: ReportCategory) {
  const v = (k: string) => c.fields.find((f) => f.key === k)?.value;
  const reason = c.fields.find((f) => f.key === "urgency")?.reason;
  return [c.title, v("size"), reason].filter(Boolean).join(". ").slice(0, 200);
}

function Dots({ step }: { step: Step }) {
  const i = step === "what" ? 0 : step === "review" ? 1 : 2;
  return (
    <span className="flex items-center gap-1.5" role="img" aria-label={`Step ${i + 1} of 3`}>
      {[0, 1, 2].map((d) => (
        <span
          key={d}
          className={cn(
            "h-1.5 rounded-full transition-all duration-300",
            d === i ? "w-5 bg-ink" : "w-1.5 bg-hairline",
            d < i && "bg-ink/40",
          )}
        />
      ))}
    </span>
  );
}

function ReportFlow() {
  const [step, setStep] = useState<Step>("what");
  const [cat, setCat] = useState<ReportCategory | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | undefined>();
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  // Live AI read of the resident's own photo (one call per report; tiles and +1s make none).
  const [reading, setReading] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  const [parent, setParent] = useState<{
    id: string;
    neighbors: number;
    address: string;
    sr: string;
  } | null>(null);
  const aiCall = useRef<AiCallInfo | null>(null);
  const crewNote = useRef<string | null>(null);
  // Bumped on every new pick/photo/back so a late AI answer can't pull the user forward again.
  const run = useRef(0);
  const reports = useReports();
  const pos = useReportLocation();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    },
    [photoUrl],
  );

  // The joined report as it is right now (live neighbor count and status from the store).
  const liveParentRow = parent ? reports.find((r) => r.id === parent.id) : undefined;
  const parentLive = parent ? { ...parent, neighbors: liveParentRow?.neighbors ?? parent.neighbors } : null;
  // This device already reported, joined or voted on it: no second +1 for the same phone.
  const alreadyOn = !!liveParentRow && (liveParentRow.joined || liveParentRow.mine);
  const sentParent = result?.kind === "plus_one" ? reports.find((r) => r.id === result.id) : undefined;
  // After the +1 the store already counts you; fall back to the count we recorded.
  const sentNeighbors = Math.max(sentParent?.neighbors ?? 0, result?.neighbors ?? 0);

  const pick = (c: ReportCategory) => {
    run.current++;
    setReading(false);
    setCat(c);
    crewNote.current = tileCrewNote(c);
    // Demo tiles: cached result, instant, no AI call. The pothole tile duplicates the hero (m1);
    // its neighbor count is the live one, so every screen tells the same story.
    const hero = reports.find((r) => r.id === DUPLICATE_PARENT);
    setParent(
      c.duplicates > 0
        ? {
            id: DUPLICATE_PARENT,
            neighbors: hero?.neighbors ?? c.duplicates,
            address: hero?.address ?? HERO.address,
            sr: DUPLICATE_SR,
          }
        : null,
    );
    setReadFailed(false);
    setReady(false);
    setStep("review");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setReady(true), ANALYZE_MS);
    scrollFlowToTop(mainRef.current);
  };

  /** The resident's own photo: downscale, one analyze-photo call, map to fields; else pick a tile. */
  const onPhoto = async (file: File) => {
    const mine = ++run.current;
    setPhotoUrl(URL.createObjectURL(file));
    setReadFailed(false);
    setReading(true);
    setReady(false);
    setCat({
      ...REPORT_CATEGORIES[0]!,
      key: "pothole",
      fields: REPORT_CATEGORIES[0]!.fields,
      duplicates: 0,
    });
    setStep("review");
    scrollFlowToTop(mainRef.current);
    const live = await readPhoto(file, pos);
    if (mine !== run.current) return;
    aiCall.current = live.call;
    setReading(false);
    if (!live.ok) {
      setCat(null);
      setStep("what");
      setReadFailed(true);
      return;
    }
    const c = intakeToCategory(live.result, pos.address);
    crewNote.current = live.result.crew_note || null;
    let dup = findDuplicate(c.key, pos, reports);
    if (dup) {
      const decision = await checkDuplicate({ data: {
        category: c.key, description: live.result.title + ". " + live.result.crew_note,
        candidate: { id: dup.id, category: dup.category, description: dup.title },
        distance_m: distanceM(pos, dup), radius_m: dup.id === "m1" && c.key === "pothole" ? 150 : 50,
      } });
      if (mine !== run.current) return;
      recordAiCall(dup.id, decision.call);
      if (decision.probability < 0.5) dup = null;
    }
    setParent(
      dup
        ? {
            id: dup.id,
            neighbors: dup.neighbors,
            address: dup.address,
            sr: dup.srNumber ?? (dup.id === DUPLICATE_PARENT ? DUPLICATE_SR : ""),
          }
        : null,
    );
    setCat({ ...c, duplicates: dup ? dup.neighbors : 0 });
    setReady(true);
  };

  const submit = () => {
    if (!cat) return;
    if (parent && alreadyOn) {
      // Already on it from this phone: show where it stands, add nothing.
      setResult({
        id: parent.id,
        sr: parent.sr,
        kind: "plus_one",
        neighbors: parentLive?.neighbors ?? parent.neighbors,
        address: parent.address,
        already: true,
      });
    } else if (parent) {
      // Joining an existing report: a +1, never an AI call (SPEC §12.1).
      addPlusOne(parent.id);
      // If the resident's photo was read on the way here, that one call counts toward this report.
      recordAiCall(parent.id, aiCall.current);
      setResult({
        id: parent.id,
        sr: parent.sr,
        kind: "plus_one",
        neighbors: parent.neighbors + 1,
        address: parent.address,
      });
    } else {
      const r = submitReport({
        category: cat.key,
        title: cat.title,
        address: pos.address,
        lat: pos.lat,
        lng: pos.lng,
        ...(cat.hazard ? { hazard: true } : {}),
        // The safety score reads the title and crew note (one AI call, never on a +1).
        ...(crewNote.current ? { crewNote: crewNote.current } : {}),
      });
      recordAiCall(r.id, aiCall.current);
      setResult({ id: r.id, sr: r.srNumber ?? "", kind: "new", neighbors: 0, address: r.address });
    }
    setStep("sent");
    scrollFlowToTop(mainRef.current);
  };

  const reset = () => {
    run.current++;
    aiCall.current = null;
    crewNote.current = null;
    setStep("what");
    setCat(null);
    setParent(null);
    setReading(false);
    setReadFailed(false);
    setPhotoUrl(undefined);
    setResult(null);
  };

  return (
    <main ref={mainRef} className="flex min-h-dvh flex-1 flex-col [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:min-h-full">
      <div className="flex min-h-14 shrink-0 items-center justify-between px-2 pt-[env(safe-area-inset-top)]">
        {step === "review" ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back"
            onClick={() => {
              run.current++;
              setReading(false);
              setStep("what");
            }}
          >
            <ArrowLeft />
          </Button>
        ) : (
          <Button asChild variant="ghost" size="icon">
            <Link to="/resident" aria-label="Close">
              <X />
            </Link>
          </Button>
        )}
        <Dots step={step} />
        <span className="size-(--button-h)" aria-hidden="true" />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {step === "what" ? (
          <motion.section
            key="what"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex flex-1 flex-col px-4 pb-6"
            aria-labelledby="what-h"
          >
            <h1 id="what-h" className="text-title-1 text-ink">
              {photoUrl ? "What is it?" : "What's wrong?"}
            </h1>
            <Viewfinder
              className="mt-4 h-[34dvh] min-h-[220px] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:h-[280px] [@media(max-height:700px)]:h-[28dvh] [@media(max-height:700px)]:min-h-[170px]"
              preview={photoUrl}
              onPhoto={(f) => void onPhoto(f)}
            />
            {readFailed ? (
              <p
                role="status"
                className="mt-4 rounded-card bg-muted px-3.5 py-2.5 text-body-strong text-ink"
              >
                Couldn't read the photo. Pick what you see.
              </p>
            ) : null}
            <div className="mt-5 flex items-center justify-between gap-2">
              <p className="text-caption font-semibold text-steel">
                {photoUrl ? "Pick what you see" : "Or tap one"}
              </p>
              <HonestyTag kind="simulated" />
            </div>
            <ul className="mt-2 grid grid-cols-3 gap-2.5">
              {REPORT_CATEGORIES.map((c) => (
                <li key={c.key}>
                  <button
                    type="button"
                    onClick={() => pick(c)}
                    aria-label={c.label}
                    className={cn(
                      "group block w-full rounded-tile text-left",
                      photoUrl && "ring-2 ring-lake/0 hover:ring-lake/40",
                    )}
                  >
                    <DemoPhoto
                      photo={c.photo}
                      showLabel={false}
                      className="aspect-square w-full rounded-tile"
                    />
                    <span className="mt-1.5 block text-caption font-semibold text-ink">
                      {c.label}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {/* SPEC §4.1: secondary path for when there's no photo (e.g. driving: use Siri). */}
            <Button asChild variant="ghost" size="lg" className="mt-3 [@media(max-height:700px)]:mt-1.5">
              <Link to="/resident/voice">
                <Mic aria-hidden="true" />
                No photo? Report by voice
              </Link>
            </Button>
          </motion.section>
        ) : null}

        {step === "review" && cat ? (
          <motion.section
            key="review"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex flex-1 flex-col"
            aria-labelledby="review-h"
          >
            <DemoPhoto photo={cat.photo} src={photoUrl} className="h-48 w-full" />
            <div className="relative -mt-6 flex flex-1 flex-col rounded-t-sheet bg-card px-4 pt-4 pb-44">
              <div className="flex items-center justify-between gap-2">
                <h1 id="review-h" className="text-title-2 text-ink">
                  Here's what we'll send
                </h1>
                <HonestyTag kind="simulated" />
              </div>
              <AiFieldReveal
                key={`${cat.key}-${photoUrl ?? "tile"}-${reading ? "r" : "d"}`}
                fields={cat.fields}
                ready={ready}
                className="mt-3"
              />
              {reading ? <p className="mt-3 text-caption text-steel">Reading your photo…</p> : null}
            </div>

            <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] border-t border-hairline bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {parentLive ? (
                <div className="mb-3 flex items-center gap-3 rounded-card bg-marigold-tint px-3 py-2.5 [@media(max-height:700px)]:mb-2 [@media(max-height:700px)]:py-1.5">
                  <NeighborStack
                    people={facesFor(parentLive.neighbors, alreadyOn)}
                    total={parentLive.neighbors}
                    size={28}
                    sentence={false}
                  />
                  <p className="min-w-0 text-body-strong leading-tight text-balance text-ink [@media(max-height:700px)]:text-caption [@media(max-height:700px)]:font-semibold">
                    {alreadyOn
                      ? `You're already on this, with ${Math.max(parentLive.neighbors - 1, 0).toLocaleString("en-US")} neighbors`
                      : `${parentLive.neighbors.toLocaleString("en-US")} neighbors already reported this`}
                  </p>
                </div>
              ) : null}
              <Button size="lg" onClick={submit} disabled={!ready}>
                {parentLive ? (alreadyOn ? "See where it stands" : "Add my +1") : "Send to 311"}
              </Button>
            </div>
          </motion.section>
        ) : null}

        {step === "sent" && cat && result ? (
          <motion.section
            key="sent"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.15 }}
            className="flex flex-1 flex-col px-4 pb-6"
            aria-labelledby="sent-h"
          >
            <div className="flex flex-col items-center pt-6 text-center">
              <SentCheck />
              <h1 id="sent-h" className="mt-5 text-display text-ink">
                {result.already ? "You're already on this." : result.kind === "plus_one" ? "You're on it." : "Sent to 311."}
              </h1>
              <p className="mt-2 max-w-[30ch] text-body text-steel">
                {result.kind === "plus_one"
                  ? `You and ${(sentNeighbors - 1).toLocaleString("en-US")} neighbors are on this. We'll ask you to confirm when it's fixed.`
                  : "We'll ask neighbors to confirm when the City marks it done."}
              </p>
            </div>

            {result.kind === "plus_one" ? (
              <div className="mt-6 flex justify-center">
                <NeighborStack
                  people={facesFor(sentNeighbors, true)}
                  total={sentNeighbors}
                  size={34}
                  sentence={false}
                />
              </div>
            ) : null}

            <div className="mt-8 rounded-card bg-card p-4 ring-1 ring-hairline ring-inset">
              <div className="flex items-center justify-between gap-2">
                <span>
                  <span className="block text-caption text-steel">City request number</span>
                  <span className="block text-data text-ink">{result.sr}</span>
                </span>
                <HonestyTag kind="simulated" />
              </div>
              {/* A +1 joins an existing report: show where that report really is (e.g. disputed). */}
              {result.kind === "plus_one" && sentParent ? (
                <StatusTracker
                  step={STEP[sentParent.status]}
                  disputed={sentParent.status === "disputed"}
                  className="mt-4"
                />
              ) : (
                <StatusTracker step={0} dates={["Today"]} className="mt-4" />
              )}
            </div>

            <div className="mt-auto grid gap-2 pt-8">
              <Button asChild size="lg">
                <Link to="/resident" search={{ r: result.id }}>
                  See it on the map
                </Link>
              </Button>
              <Button size="lg" variant="ghost" onClick={reset}>
                Report something else
              </Button>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </main>
  );
}
