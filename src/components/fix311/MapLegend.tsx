import { useEffect, useRef, useState } from "react";
import { Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Row = { label: string; swatch: React.ReactNode };

const ring = (cls: string) => (
  <span className={cn("size-4 rounded-full border-[3px] bg-white", cls)} aria-hidden="true" />
);
const line = (cls: string, dashed = false) => (
  <span
    aria-hidden="true"
    className={cn("h-1 w-5 rounded-full", cls)}
    style={
      dashed
        ? { background: "repeating-linear-gradient(90deg, #41B6E6 0 5px, transparent 5px 8px)" }
        : undefined
    }
  />
);

const MARKERS: Row[] = [
  { label: "Reported", swatch: ring("border-flag-red") },
  { label: "Crew assigned", swatch: ring("border-ink") },
  { label: "City says done", swatch: ring("border-flag-blue") },
  { label: "Fixed together", swatch: ring("border-fixed-green") },
  {
    label: "Still broken",
    swatch: (
      <span className="relative">
        {ring("border-flag-red")}
        <span className="absolute -top-1 -right-1 size-2 rounded-full bg-flag-red" />
      </span>
    ),
  },
  { label: "Hazard", swatch: ring("border-dashed border-flag-blue") },
];
const LINES: Row[] = [
  { label: "Damaged road", swatch: line("bg-flag-red") },
  { label: "Crew working", swatch: line("bg-ink") },
  { label: "Ice or snow", swatch: line("", true) },
];

/**
 * The map legend, the same in both modes (SPEC §6.5). Collapsed by default behind one 44 px
 * "i" button; opens a small panel with its own close button. `opens` picks the direction the
 * panel unfolds from the button so it never runs off the map.
 */
export function MapLegend({
  className,
  defaultOpen = false,
  opens = "down",
  align = "end",
  bare = false,
}: {
  className?: string | undefined;
  defaultOpen?: boolean | undefined;
  opens?: "down" | "up" | undefined;
  align?: "start" | "end" | undefined;
  /** Render just the icon button (no white chip), for embedding inside another chip. */
  bare?: boolean | undefined;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const root = useRef<HTMLDivElement>(null);

  // Tap anywhere else or press Escape to close.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Hide the map legend" : "Show the map legend"}
        className={cn(
          "inline-flex size-11 items-center justify-center rounded-full text-ink",
          bare ? "hover:bg-sky" : "bg-white shadow-float hover:bg-sky",
          open && "bg-sky",
        )}
      >
        <Info className="size-[18px]" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Map legend"
          className={cn(
            "absolute z-40 w-56 rounded-card bg-white p-3 text-ink shadow-float ring-1 ring-hairline",
            opens === "down" ? "top-[calc(100%+6px)]" : "bottom-[calc(100%+6px)]",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="text-body-strong">What the map shows</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close the legend"
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-steel hover:bg-muted"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          {/* One column: every label stays on one line, in both modes and at any width. */}
          <ul className="grid gap-y-2">
            {MARKERS.map((r) => (
              <li key={r.label} className="flex items-center gap-2 text-caption whitespace-nowrap">
                <span className="flex w-5 justify-center">{r.swatch}</span>
                {r.label}
              </li>
            ))}
          </ul>
          <ul className="mt-3 grid gap-2 border-t border-hairline pt-3">
            {LINES.map((r) => (
              <li key={r.label} className="flex items-center gap-2 text-caption whitespace-nowrap">
                <span className="flex w-5 justify-center">{r.swatch}</span>
                {r.label}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
