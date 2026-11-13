import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { distanceM } from "@/lib/geo";
import { DB_FEATURES } from "@/lib/config";
import { submitVerification, thumbDataUrl, type VerificationResult } from "@/lib/ai/client";
import { demoPhotoFor, demoVerifyFallback, type VerifyDemoPhoto } from "@/lib/ai/verify";
import { PHOTOS } from "@/lib/demo-content";
import { addMyVerification, getReports, useReports } from "@/lib/reports-store";
import { recordVerification } from "@/lib/comments-store";
import { AiChip } from "./AiChip";
import { VerifyConfirmSheet } from "./VerifyConfirmSheet";

export const VERIFY_RADIUS_M = 75;
export type Verdict = "fixed" | "still_broken";

const HAZARD_CATEGORIES = new Set(["ice", "snow", "flooding"]);
/** Give up waiting on the server after this long and count the vote on the device (never hang). */
const CLIENT_TIMEOUT_MS = 12_000;

/**
 * The words for the two votes. Regular reports: "Still broken" / "It's fixed". Hazards: "Still icy"
 * (snow: "Still snowy", flooding: "Still flooded") / "Cleared". Used by the buttons, the confirm
 * sheet, the toast and the tracker page.
 */
export function verifyWords(category: string | undefined, hazard?: boolean | undefined) {
  const isHazard = !!hazard || HAZARD_CATEGORIES.has(category ?? "");
  const broken = !isHazard
    ? "Still broken"
    : category === "flooding"
      ? "Still flooded"
      : category === "snow"
        ? "Still snowy"
        : "Still icy";
  const fixed = isHazard ? "Cleared" : "It's fixed";
  return {
    hazard: isHazard,
    broken,
    fixed,
    label: (v: Verdict) => (v === "fixed" ? fixed : broken),
    /** "You said it's still icy" */
    said: (v: Verdict) => `You said it's ${v === "fixed" ? (isHazard ? "cleared" : "fixed") : broken.toLowerCase()}`,
  };
}

function tooFar(d: number) {
  toast("Get closer to check it", {
    description: `You're ${Math.round(d).toLocaleString("en-US")} m away. Photos must be taken within ${VERIFY_RADIUS_M} m.`,
  });
}

/** The phone's position if we can get it quickly, else null (the server re-checks distance). */
function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 5000 },
    );
  });
}

type Choice = { kind: "device"; file: File } | { kind: "demo"; photo: VerifyDemoPhoto } | { kind: "none" };
type Done = { v: Verdict; photo: Choice["kind"]; aiLabel: string | null };

/**
 * "Still broken" / "It's fixed" (SPEC §4.4; hazards "Still icy" / "Cleared"). Either opens a small
 * confirm sheet: take a photo (camera on phones, file picker on desktop; must be within 75 m),
 * use the demo photo (demo only, no distance check), or confirm without a photo ("No photo", no
 * AI call). A photo goes to verify-photo, which records the vote and asks the AI whether the
 * original problem is still visible (one call; SPEC §7.8). The vote counts either way; the AI
 * answer is extra evidence shown with an AiChip. Afterwards the tracker and neighbor count update
 * (reports-store keeps this device's vote) and the vote goes to the report's thread.
 *
 * Hazard wording comes from the report itself (looked up by id); `hazard` / `category` override it.
 */
export function VerifyButtons({
  reportId,
  at,
  onDone,
  size = "lg",
  buttonClassName,
  hazard,
  category,
}: {
  reportId: string;
  at: { lat: number; lng: number };
  onDone?: ((v: Verdict, result: VerificationResult | null) => void) | undefined;
  size?: "lg" | "default" | undefined;
  buttonClassName?: string | undefined;
  /** Optional: force hazard wording ("Still icy" / "Cleared"). Default: from the report. */
  hazard?: boolean | undefined;
  /** Optional: the report's category (picks "Still snowy" / "Still flooded"). Default: from the report. */
  category?: string | undefined;
}) {
  const report = useReports().find((r) => r.id === reportId);
  const cat = category ?? report?.category ?? "pothole";
  const words = verifyWords(cat, hazard ?? report?.hazard);
  const input = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState<Verdict | null>(null);
  const [busy, setBusy] = useState<{ v: Verdict; kind: Choice["kind"] } | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  // A vote this device already made (earlier visit, other tab) shows as done, too.
  const prior = report?.myVerification;
  const shown: Done | null =
    done ?? (prior ? { v: prior.verdict, photo: prior.photo, aiLabel: prior.aiLabel ?? null } : null);

  const closeSheet = useCallback(() => setSheet(null), []);

  const send = async (v: Verdict, choice: Choice) => {
    let pos: { lat: number; lng: number } | null = null;
    if (choice.kind === "device") {
      pos = await currentPosition();
      if (pos) {
        const d = distanceM(pos, at);
        if (d > VERIFY_RADIUS_M) return tooFar(d);
      }
    }
    setBusy({ v, kind: choice.kind });
    let result: VerificationResult | null = null;
    const localOnly = choice.kind === "none" && DB_FEATURES.verifyWithoutPhoto === "mock";
    if (!localOnly) {
      try {
        result = await Promise.race([
          submitVerification({
            reportId,
            verdict: v,
            file: choice.kind === "device" ? choice.file : null,
            demoPhoto: choice.kind === "demo" ? choice.photo : null,
            at: pos,
          }),
          new Promise<null>((r) => setTimeout(() => r(null), CLIENT_TIMEOUT_MS)),
        ]);
      } catch {
        result = null; // Offline or server error: the vote still counts on this device.
      }
    }
    // Not in the shared database (local dev, a report only on this device): count it here.
    if (result && !result.accepted && (result.rejectedReason === "no_database" || result.rejectedReason === "not_found")) {
      result = null;
    }
    if (result && !result.accepted) {
      setBusy(null);
      if (result.rejectedReason === "too_far") return tooFar(result.distanceM ?? VERIFY_RADIUS_M + 1);
      toast("Couldn't record that", { description: "Try again in a moment." });
      return;
    }
    const photoUrl =
      result?.photoUrl ??
      (choice.kind === "device" ? await thumbDataUrl(choice.file) : choice.kind === "demo" ? PHOTOS[choice.photo].src : null);
    // The demo photo has a known answer: show it when the server couldn't check (offline, no database).
    const cached = !result?.ai && choice.kind === "demo" ? demoVerifyFallback(choice.photo, cat) : null;
    const ai: VerificationResult["ai"] =
      result?.ai ??
      (cached
        ? { stillVisible: cached.still_visible, confidence: cached.confidence, label: cached.label, chip: `AI: ${cached.label}`, source: "cached" }
        : null);
    const aiLabel = ai?.label ?? null;
    addMyVerification({
      reportId,
      verdict: v,
      photo: choice.kind,
      aiLabel,
      aiSource: ai?.source ?? null,
      stored: result?.stored ?? false,
      at: Date.now(),
    });
    recordVerification({
      reportId,
      verdict: v,
      photoUrl,
      ai: ai ? { label: ai.label, stillVisible: ai.stillVisible, chip: ai.chip } : null,
      demoPhoto: choice.kind === "demo",
    });
    setBusy(null);
    setDone({ v, photo: choice.kind, aiLabel });
    const n = getReports().find((r) => r.id === reportId)?.neighbors ?? 0;
    toast.success(`Thanks. ${words.said(v)}.`, {
      description: `${choice.kind === "none" ? "No photo. " : ""}${n.toLocaleString("en-US")} ${n === 1 ? "neighbor is" : "neighbors are"} on this now.`,
    });
    onDone?.(v, result);
  };

  // Keep the last vote's words while the sheet animates out.
  const sheetV = useRef<Verdict>("still_broken");
  if (sheet) sheetV.current = sheet;

  return (
    <div className="grid gap-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const v = sheet;
          e.target.value = "";
          if (!f || !v) return;
          setSheet(null);
          void send(v, { kind: "device", file: f });
        }}
      />
      {shown ? (
        <div role="status" className="rounded-card bg-muted px-3.5 py-2.5">
          <p className="text-body-strong text-ink">Thanks. {words.said(shown.v)}.</p>
          {shown.photo === "none" ? (
            <p className="mt-1.5 flex items-center gap-2 text-caption text-steel">
              <span className="inline-flex h-6 items-center rounded-chip bg-white px-2 font-semibold text-ink ring-1 ring-hairline ring-inset">
                No photo
              </span>
              Your vote still counts
            </p>
          ) : shown.aiLabel ? (
            <p className="mt-1.5 flex items-center gap-2 text-caption text-ink">
              <AiChip />
              <span className="min-w-0">{shown.aiLabel.replace(/\.$/, "")}</span>
            </p>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            size={size}
            variant="outline"
            className={cn("text-flag-red", buttonClassName)}
            disabled={!!busy}
            aria-haspopup="dialog"
            onClick={() => setSheet("still_broken")}
          >
            {busy?.v === "still_broken" ? "Saving…" : words.broken}
          </Button>
          <Button
            size={size}
            variant="outline"
            className={buttonClassName}
            disabled={!!busy}
            aria-haspopup="dialog"
            onClick={() => setSheet("fixed")}
          >
            {busy?.v === "fixed" ? "Saving…" : words.fixed}
          </Button>
        </div>
      )}
      {busy ? (
        <p role="status" className="text-center text-caption text-steel">
          {busy.kind === "none" ? "Saving your vote…" : "Checking the photo…"}
        </p>
      ) : null}
      <VerifyConfirmSheet
        open={sheet !== null}
        title={words.label(sheetV.current)}
        demoPhoto={demoPhotoFor(sheetV.current, cat)}
        onClose={closeSheet}
        onTakePhoto={() => input.current?.click()}
        onDemoPhoto={() => {
          const v = sheet;
          if (!v) return;
          setSheet(null);
          void send(v, { kind: "demo", photo: demoPhotoFor(v, cat) });
        }}
        onNoPhoto={() => {
          const v = sheet;
          if (!v) return;
          setSheet(null);
          void send(v, { kind: "none" });
        }}
      />
    </div>
  );
}
