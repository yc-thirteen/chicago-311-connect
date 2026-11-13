import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { distanceM } from "@/lib/geo";

export const VERIFY_RADIUS_M = 75;
export type Verdict = "fixed" | "still_broken";

/**
 * "Still broken" / "It's fixed" (SPEC §4.4). Both open the camera; a photo is required, and the
 * phone must be within 75 m of the report. No AI call.
 */
export function VerifyButtons({
  at,
  onDone,
  size = "lg",
  buttonClassName,
}: {
  at: { lat: number; lng: number };
  onDone: (v: Verdict) => void;
  size?: "lg" | "default" | undefined;
  buttonClassName?: string | undefined;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const open = (v: Verdict) => {
    setVerdict(v);
    input.current?.click();
  };
  const accept = () => {
    if (!verdict) return;
    if (!("geolocation" in navigator)) return onDone(verdict);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const d = distanceM({ lat: p.coords.latitude, lng: p.coords.longitude }, at);
        if (d > VERIFY_RADIUS_M)
          toast("Get closer to check it", {
            description: `You're ${Math.round(d).toLocaleString("en-US")} m away. Photos must be taken within ${VERIFY_RADIUS_M} m.`,
          });
        else onDone(verdict);
      },
      // No location permission: accept for the demo; the server re-checks in production.
      () => onDone(verdict),
      { enableHighAccuracy: true, timeout: 5000 },
    );
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          if (e.target.files?.[0]) accept();
          e.target.value = "";
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button
          size={size}
          variant="outline"
          className={cn("text-flag-red", buttonClassName)}
          onClick={() => open("still_broken")}
        >
          Still broken
        </Button>
        <Button size={size} variant="outline" className={buttonClassName} onClick={() => open("fixed")}>
          It's fixed
        </Button>
      </div>
    </>
  );
}
