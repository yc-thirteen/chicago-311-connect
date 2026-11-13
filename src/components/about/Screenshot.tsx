import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type ShotAspect = "phone" | "desktop";

/**
 * Resident shots are the 390×844 phone screen (780×1688 WebP at 2x); console shots are 16:10
 * crops at 2x, saved at 1600×1000, so one ratio fits every file in its frame.
 */
const RATIO: Record<ShotAspect, string> = { phone: "390 / 844", desktop: "1440 / 900" };

/**
 * The frame for a shot: the explicit `aspect` from about.ts, else a guess from the path
 * (anything named for the console is a desktop shot).
 */
export function aspectOf(item: {
  screenshot: string;
  aspect?: ShotAspect | undefined;
}): ShotAspect {
  if (item.aspect) return item.aspect;
  return /city|console|schedule|priority|block|work-order/i.test(item.screenshot)
    ? "desktop"
    : "phone";
}

/**
 * A real app screenshot in a quiet device frame: phone shots get the ink bezel the resident
 * desktop frame uses; desktop shots get a hairline window. When the file is missing or fails to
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
