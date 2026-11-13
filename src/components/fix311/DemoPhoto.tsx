import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { cn } from "@/lib/utils";
import { PHOTOS, type DemoPhotoKey } from "@/lib/demo-content";

/**
 * A real photo from public/demo/. If the file isn't there yet, shows an asphalt-toned
 * placeholder that names the photo the team still needs to take.
 */
export function DemoPhoto({
  photo,
  className,
  tone = "dark",
  draggable,
  showLabel = true,
  src,
}: {
  photo: DemoPhotoKey;
  className?: string | undefined;
  tone?: "dark" | "light" | undefined;
  draggable?: boolean | undefined;
  /** Placeholder only: hide the caption on thumbnails and where a tag already names the photo. */
  showLabel?: boolean | undefined;
  /** A real image URL (e.g. the resident's own photo) that replaces the demo file. */
  src?: string | undefined;
}) {
  const p = PHOTOS[photo];
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // SSR'd <img> can fail before React hydrates and attaches onError; check once on mount.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed && !src) {
    return (
      <div
        role="img"
        aria-label={p.alt}
        className={cn(
          "flex flex-col items-center justify-center gap-1.5 text-center",
          tone === "dark" ? "bg-[#5F666F] text-white/85" : "bg-[#A9B0B8] text-white",
          className,
        )}
      >
        <Camera className="size-5" aria-hidden="true" />
        {showLabel ? <span className="px-2 text-caption">{p.label}</span> : null}
      </div>
    );
  }
  return (
    <img
      ref={img}
      src={src ?? p.src}
      alt={p.alt}
      draggable={draggable}
      onError={() => setFailed(true)}
      className={cn("object-cover", className)}
    />
  );
}
