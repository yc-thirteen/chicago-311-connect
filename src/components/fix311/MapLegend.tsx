import { useState } from "react";
import { ChevronDown, Info } from "lucide-react";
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

const ROWS: Row[] = [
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
  { label: "Damaged road", swatch: line("bg-flag-red") },
  { label: "Crew working", swatch: line("bg-ink") },
  { label: "Ice or snow", swatch: line("", true) },
];

/** One small collapsible legend, the same in both map modes (SPEC §6.5). */
export function MapLegend({
  className,
  defaultOpen = false,
}: {
  className?: string | undefined;
  defaultOpen?: boolean | undefined;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={cn("rounded-card bg-white text-ink shadow-float", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-9 w-full items-center gap-1.5 rounded-card px-3 text-caption font-semibold"
      >
        <Info className="size-3.5 text-steel" aria-hidden="true" />
        Legend
        <ChevronDown
          className={cn("ml-auto size-3.5 text-steel transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <ul className="grid gap-1.5 px-3 pb-3">
          {ROWS.map((r) => (
            <li key={r.label} className="flex items-center gap-2 text-caption">
              <span className="flex w-5 justify-center">{r.swatch}</span>
              {r.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
