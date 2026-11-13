import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DEMO_POINT } from "@/lib/config";
import { NEIGHBORS, YOU } from "@/lib/demo-content";
import { REPORT_CATEGORIES, type ReportCategory } from "@/lib/report-categories";
import { addMyReport, simulatedSrNumber } from "@/lib/my-reports";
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
type Result = { id: string; sr: string; kind: "new" | "plus_one"; neighbors: number };

// The pothole tile's duplicate is the S Woodlawn pothole already on the map (demo marker m1).
const DUPLICATE_PARENT = "m1";
const DUPLICATE_SR = "SR26-04417390";
const ANALYZE_MS = 900; // cached result; the live call (≤ 8 s, SPEC §12) replaces this later

/** Silent location (SPEC §4.1). Uses the phone's position only if it's near the demo area. */
// Where a brand-new demo report goes when there's no nearby GPS fix: an open spot west of the
// demo pothole, so the two markers don't stack.
const DEMO_NEW_SPOT = { lat: 41.7908, lng: -87.6, address: "S Ellis Ave & E 57th St", gps: false };

function useReportLocation() {
  const [pos, setPos] = useState<{ lat: number; lng: number; address: string; gps: boolean }>(DEMO_NEW_SPOT);
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const dLat = (p.coords.latitude - DEMO_POINT.lat) * 111_000;
        const dLng = (p.coords.longitude - DEMO_POINT.lng) * 83_000;
        if (Math.hypot(dLat, dLng) < 1500) setPos({ lat: p.coords.latitude, lng: p.coords.longitude, address: "Your location", gps: true });
      },
      () => {},
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60_000 },
    );
  }, []);
  return pos;
}

function Dots({ step }: { step: Step }) {
  const i = step === "what" ? 0 : step === "review" ? 1 : 2;
  return (
    <span className="flex items-center gap-1.5" role="img" aria-label={`Step ${i + 1} of 3`}>
      {[0, 1, 2].map((d) => (
        <span key={d} className={cn("h-1.5 rounded-full transition-all duration-300", d === i ? "w-5 bg-ink" : "w-1.5 bg-hairline", d < i && "bg-ink/40")} />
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
  const pos = useReportLocation();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => {
    clearTimeout(timer.current);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);

  const pick = (c: ReportCategory) => {
    setCat(c);
    setReady(false);
    setStep("review");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setReady(true), ANALYZE_MS);
    window.scrollTo({ top: 0 });
  };

  const submit = () => {
    if (!cat) return;
    const isPlusOne = cat.duplicates > 0;
    const id = crypto.randomUUID();
    const sr = isPlusOne ? DUPLICATE_SR : simulatedSrNumber();
    const neighbors = isPlusOne ? cat.duplicates + 1 : 0;
    addMyReport({
      id,
      kind: isPlusOne ? "plus_one" : "new",
      ...(isPlusOne ? { parentId: DUPLICATE_PARENT } : {}),
      category: cat.key,
      title: cat.title,
      address: isPlusOne ? "S Woodlawn Ave & E 58th St" : pos.address,
      lat: isPlusOne ? DEMO_POINT.lat : pos.lat,
      lng: isPlusOne ? DEMO_POINT.lng : pos.lng,
      srNumber: sr,
      neighbors,
      createdAt: Date.now(),
      ...(cat.hazard ? { hazard: true } : {}),
    });
    setResult({ id: isPlusOne ? DUPLICATE_PARENT : id, sr, kind: isPlusOne ? "plus_one" : "new", neighbors });
    setStep("sent");
    window.scrollTo({ top: 0 });
  };

  const reset = () => {
    setStep("what");
    setCat(null);
    setPhotoUrl(undefined);
    setResult(null);
  };

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between px-2">
        {step === "review" ? (
          <Button variant="ghost" size="icon" aria-label="Back" onClick={() => setStep("what")}>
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
              className="mt-4 h-[34dvh] min-h-[220px]"
              preview={photoUrl}
              onPhoto={(f) => setPhotoUrl(URL.createObjectURL(f))}
            />
            <div className="mt-5 flex items-center justify-between gap-2">
              <p className="text-caption font-semibold text-steel">{photoUrl ? "Pick what you see" : "Or tap one"}</p>
              <HonestyTag kind="simulated" />
            </div>
            <ul className="mt-2 grid grid-cols-3 gap-2.5">
              {REPORT_CATEGORIES.map((c) => (
                <li key={c.key}>
                  <button
                    type="button"
                    onClick={() => pick(c)}
                    aria-label={c.label}
                    className={cn("group block w-full rounded-tile text-left", photoUrl && "ring-2 ring-lake/0 hover:ring-lake/40")}
                  >
                    <DemoPhoto photo={c.photo} showLabel={false} className="aspect-square w-full rounded-tile" />
                    <span className="mt-1.5 block text-caption font-semibold text-ink">{c.label}</span>
                  </button>
                </li>
              ))}
            </ul>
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
              <AiFieldReveal key={cat.key} fields={cat.fields} ready={ready} className="mt-3" />
            </div>

            <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] border-t border-hairline bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {cat.duplicates > 0 ? (
                <div className="mb-3 flex items-center gap-3 rounded-card bg-marigold-tint px-3 py-2.5">
                  <NeighborStack people={NEIGHBORS.slice(0, cat.duplicates)} total={cat.duplicates} size={28} sentence={false} />
                  <p className="text-body-strong leading-tight text-balance text-ink">{cat.duplicates} neighbors already reported this</p>
                </div>
              ) : null}
              <Button size="lg" onClick={submit} disabled={!ready}>
                {cat.duplicates > 0 ? "Add my +1" : "Send to 311"}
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
                {result.kind === "plus_one" ? "You're on it." : "Sent to 311."}
              </h1>
              <p className="mt-2 max-w-[30ch] text-body text-steel">
                {result.kind === "plus_one"
                  ? `You and ${cat.duplicates} neighbors are on this. We'll ask you to confirm when it's fixed.`
                  : "We'll ask neighbors to confirm when the City marks it done."}
              </p>
            </div>

            {result.kind === "plus_one" ? (
              <div className="mt-6 flex justify-center">
                <NeighborStack people={[...NEIGHBORS.slice(0, cat.duplicates), YOU]} total={result.neighbors} size={34} sentence={false} />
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
              <StatusTracker step={0} dates={["Today"]} className="mt-4" />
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
