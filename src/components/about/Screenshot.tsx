import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";

export type ShotAspect = "phone" | "desktop";

/**
 * Resident shots are the 390×844 phone screen (780×1688 WebP at 2x); console shots are 16:10
 * crops (e.g. 768×480 at 2x = 1536×960), so one ratio fits every file in its frame.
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
 * load (console shots are captured after the rebuild), a neutral placeholder of the same ratio takes its place.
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
  const [failed, setFailed] = useState(!src);
  const img = useRef<HTMLImageElement>(null);

  // A 404 can fire before hydration attaches onError: check once on mount.
  useEffect(() => {
    setFailed(!src);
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
        {failed || !src ? (
          <div
            role="img"
            aria-label={alt}
            className="absolute inset-0 flex flex-col justify-end gap-1.5 p-4"
          >
            {/* Faint app skeleton so the placeholder reads as "a screen goes here", not an error. */}
            <div aria-hidden="true" className="absolute inset-x-4 top-5 space-y-2.5">
              <span className="block h-2.5 w-2/3 rounded-full bg-[#DFE5EC]" />
              <span className="block h-2.5 w-1/2 rounded-full bg-[#DFE5EC]" />
              {phone ? <span className="mt-4 block h-28 rounded-tile bg-[#E7ECF1]" /> : null}
            </div>
            <ChicagoStar className="relative size-4 text-flag-blue" />
            <span className="relative text-caption text-steel line-clamp-2">{alt}</span>
          </div>
        ) : (
          <img
            ref={img}
            src={src}
            alt={alt}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            onError={() => setFailed(true)}
            className="absolute inset-0 size-full object-cover object-top"
          />
        )}
      </div>
    </div>
  );
}
