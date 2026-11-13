import { useCallback, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { DemoPhotoKey } from "@/lib/demo-content";
import { DemoPhoto } from "./DemoPhoto";

/**
 * Drag to compare. Left = reported photo, right = the after photo.
 * If neighbors dispute a "done", pass `disputed` and the after photo is their "still broken" shot.
 */
export function BeforeAfter({
  before = "potholeBefore",
  after = "potholeAfter",
  disputed = false,
  afterLabel,
  className,
}: {
  before?: DemoPhotoKey | undefined;
  after?: DemoPhotoKey | undefined;
  disputed?: boolean | undefined;
  /** Override the right-hand tag (e.g. "City says done" before neighbors confirm). */
  afterLabel?: string | undefined;
  className?: string | undefined;
}) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const moveTo = useCallback((clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    setPos(Math.min(96, Math.max(4, ((clientX - r.left) / r.width) * 100)));
  }, []);

  return (
    <div
      ref={box}
      className={cn(
        "relative aspect-[4/3] touch-none overflow-hidden rounded-card select-none",
        className,
      )}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        moveTo(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <DemoPhoto
        photo={after}
        tone="light"
        showLabel={false}
        className="absolute inset-0 size-full"
        draggable={false}
      />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <DemoPhoto
          photo={before}
          showLabel={false}
          className="absolute inset-0 size-full"
          draggable={false}
        />
      </div>

      <span className="absolute bottom-3 left-3 rounded-chip bg-white/95 px-2 py-1 text-caption font-semibold text-ink">
        Reported
      </span>
      <span
        className={cn(
          "absolute right-3 bottom-3 rounded-chip px-2 py-1 text-caption font-semibold",
          disputed ? "bg-flag-red text-white" : "bg-white/95 text-ink",
        )}
      >
        {disputed ? "Still broken" : (afterLabel ?? "Confirmed by neighbors")}
      </span>

      <div
        aria-hidden="true"
        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white"
        style={{ left: `${pos}%` }}
      />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Compare before and after"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setPos((p) => Math.max(4, p - 5));
          if (e.key === "ArrowRight") setPos((p) => Math.min(96, p + 5));
        }}
        className="absolute top-1/2 flex size-11 -translate-1/2 cursor-ew-resize items-center justify-center rounded-full bg-white shadow-float"
        style={{ left: `${pos}%` }}
      >
        <svg viewBox="0 0 24 24" className="size-5 text-ink" aria-hidden="true">
          <path
            d="M9 6l-5 6 5 6M15 6l5 6-5 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
