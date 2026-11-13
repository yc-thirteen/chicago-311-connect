import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { distanceM } from "@/lib/geo";
import { submitVerification, type VerificationResult } from "@/lib/ai/client";
import { AiChip } from "./AiChip";

export const VERIFY_RADIUS_M = 75;
export type Verdict = "fixed" | "still_broken";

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

/**
 * "Still broken" / "It's fixed" (SPEC §4.4). Both open the camera; a photo is required, and the
 * phone must be within 75 m of the report. The photo goes to verify-photo, which records the vote
 * and asks the AI whether the original problem is still visible (one call; SPEC §7.8). The vote
 * counts either way; the AI answer is extra evidence shown with an AiChip.
 */
export function VerifyButtons({
  reportId,
  at,
  onDone,
  size = "lg",
  buttonClassName,
}: {
  reportId: string;
  at: { lat: number; lng: number };
  onDone?: ((v: Verdict, result: VerificationResult | null) => void) | undefined;
  size?: "lg" | "default" | undefined;
  buttonClassName?: string | undefined;
}) {
  const input = useRef<HTMLInputElement>(null);
  const verdict = useRef<Verdict | null>(null);
  const [busy, setBusy] = useState<Verdict | null>(null);
  const [done, setDone] = useState<{ v: Verdict; ai: VerificationResult["ai"] } | null>(null);

  const open = (v: Verdict) => {
    verdict.current = v;
    input.current?.click();
  };

  const send = async (file: File) => {
    const v = verdict.current;
    if (!v) return;
    const pos = await currentPosition();
    if (pos) {
      const d = distanceM(pos, at);
      if (d > VERIFY_RADIUS_M) return tooFar(d);
    }
    setBusy(v);
    let result: VerificationResult | null = null;
    try {
      result = await submitVerification({ reportId, verdict: v, file, at: pos });
    } catch {
      result = null; // Offline or server error: the vote still counts on this device.
    }
    setBusy(null);
    // No shared database on this server (e.g. local dev): the vote still counts on this device.
    if (result && !result.accepted && result.rejectedReason === "no_database") result = null;
    if (result && !result.accepted) {
      if (result.rejectedReason === "too_far") return tooFar(result.distanceM ?? VERIFY_RADIUS_M + 1);
      toast("Couldn't record that", { description: "Try again in a moment." });
      return;
    }
    setDone({ v, ai: result?.ai ?? null });
    onDone?.(v, result);
  };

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
          if (f) void send(f);
          e.target.value = "";
        }}
      />
      {done ? (
        <div role="status" className="rounded-card bg-muted px-3.5 py-2.5">
          <p className="text-body-strong text-ink">
            {done.v === "fixed" ? "Thanks. You said it's fixed." : "Thanks. You said it's still broken."}
          </p>
          {done.ai ? (
            <p className="mt-1.5 flex items-center gap-2 text-caption text-ink">
              <AiChip />
              <span className="min-w-0">{done.ai.label.replace(/\.$/, "")}</span>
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
            onClick={() => open("still_broken")}
          >
            {busy === "still_broken" ? "Checking…" : "Still broken"}
          </Button>
          <Button
            size={size}
            variant="outline"
            className={buttonClassName}
            disabled={!!busy}
            onClick={() => open("fixed")}
          >
            {busy === "fixed" ? "Checking…" : "It's fixed"}
          </Button>
        </div>
      )}
      {busy ? (
        <p role="status" className="text-center text-caption text-steel">
          Checking your photo…
        </p>
      ) : null}
    </div>
  );
}
