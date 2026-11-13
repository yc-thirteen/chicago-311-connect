import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type ShotAspect = "phone" | "panel" | "desktop";

/**
 * Resident shots are the 390×844 phone screen (780×1688 WebP at 2x). Console "panel" shots are
 * one 440 px side panel cropped to 440×640 (880×1280 WebP at 2x), so they show near their real
 * size and stay legible in a narrow tile. "desktop" is a full 16:10 console window.
 */
const RATIO: Record<ShotAspect, string> = { phone: "390 / 844", panel: "440 / 640", desktop: "1440 / 900" };

/**
 * The frame for a shot: the explicit `aspect` from about.ts, else a guess from the path
 * (console panels and windows are named for what they show).
 */
export function aspectOf(item: {
  screenshot: string;
  aspect?: ShotAspect | undefined;
}): ShotAspect {
  if (item.aspect) return item.aspect;
  if (/schedule|priority|work-order/i.test(item.screenshot)) return "panel";
  return /city|console|block/i.test(item.screenshot) ? "desktop" : "phone";
}

/**
 * A real app screenshot in a quiet device frame: phone shots get the ink bezel the resident
 * desktop frame uses; panel and desktop shots get a hairline window. When the file is missing or fails to
 * load, the whole frame is removed (never a placeholder): the card keeps only its caption.
 */
export function Screenshot({
  src,
  alt,
  aspect = "phone",
  eager = false,
  className,
}: {
  src: string | undefined;
  alt: string;
  aspect?: ShotAspect | undefined;
  eager?: boolean | undefined;
  className?: string | undefined;
}) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);

  // A 404 can fire before hydration attaches onError: check once on mount (and on src change).
  useEffect(() => {
    setFailed(false);
    const el = img.current;
    if (!src || !el || !el.complete || el.naturalWidth > 0) return;
    // "complete" with no pixels: either it already failed, or it is a lazy image that has not
    // started loading yet. Probe once to tell the two apart.
    let live = true;
    const probe = new Image();
    probe.onerror = () => {
      if (live) setFailed(true);
    };
    probe.src = src;
    return () => {
      live = false;
    };
  }, [src]);

  // Missing or broken file: render nothing. Once failed it stays hidden, so no layout loop.
  if (!src || failed) return null;

  const phone = aspect === "phone";
  return (
    <div
      className={cn(
        "relative w-full overflow-hidden",
        phone
          ? "rounded-[28px] border-[5px] border-ink bg-ink"
          : "rounded-tile bg-white ring-1 ring-hairline",
        className,
      )}
    >
      {phone ? null : (
        <div
          aria-hidden="true"
          className="flex h-5 items-center gap-1 border-b border-hairline bg-canvas px-2"
        >
          <span className="size-1.5 rounded-full bg-[#C3CCD6]" />
          <span className="size-1.5 rounded-full bg-[#C3CCD6]" />
          <span className="size-1.5 rounded-full bg-[#C3CCD6]" />
        </div>
      )}
      <div
        className={cn("relative w-full overflow-hidden bg-muted", phone && "rounded-[23px]")}
        style={{ aspectRatio: RATIO[aspect] }}
      >
        <img
          ref={img}
          src={src}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover object-top"
        />
      </div>
    </div>
  );
}
