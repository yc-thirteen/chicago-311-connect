import {
  Construction,
  Droplets,
  Footprints,
  Lightbulb,
  Rat,
  Snowflake,
  SprayCan,
  Trash2,
  TreeDeciduous,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { Category, ReportStatus } from "@/lib/demo-content";

// Glossy icon set (SPEC §11) lives in public/icons/<category>.png; lucide is the fallback.
export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  pothole: Construction,
  streetlight: Lightbulb,
  trash: Trash2,
  rodents: Rat,
  graffiti: SprayCan,
  sidewalk: Footprints,
  tree: TreeDeciduous,
  ice: Snowflake,
  snow: Snowflake,
  flooding: Droplets,
};

const RING: Record<ReportStatus, string> = {
  reported: "border-flag-red",
  crew_assigned: "border-ink",
  city_complete: "border-flag-blue",
  verified_fixed: "border-fixed-green",
  disputed: "border-flag-red",
};

export const STATUS_LABEL: Record<ReportStatus, string> = {
  reported: "Reported",
  crew_assigned: "Crew assigned",
  city_complete: "City says done",
  verified_fixed: "Fixed together",
  disputed: "Still broken",
};

/**
 * 44 px glossy disc + 3 px status ring + time badge (DESIGN §6b).
 * Hazards get a dashed blue ring; disputed markers pulse and carry a "!" badge.
 */
export function MapMarker({
  category,
  status,
  age,
  hazard = false,
  selected = false,
  label,
  onClick,
}: {
  category: Category;
  status: ReportStatus;
  age: string;
  hazard?: boolean | undefined;
  selected?: boolean | undefined;
  label: string;
  onClick?: (() => void) | undefined;
}) {
  const Icon = CATEGORY_ICON[category];
  const [iconFailed, setIconFailed] = useState(false);
  const disputed = status === "disputed";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}. ${hazard ? "Hazard" : STATUS_LABEL[status]}, ${age}`}
      aria-pressed={selected}
      className={cn(
        "group relative block rounded-full transition-[width,height] duration-[180ms] ease-out",
        selected ? "size-14" : "size-11",
      )}
    >
      {disputed ? (
        <>
          <span aria-hidden="true" className="marker-pulse absolute inset-0 rounded-full border-[3px] border-flag-red" />
          <span aria-hidden="true" className="absolute -inset-[5px] hidden rounded-full border-2 border-flag-red/35 motion-reduce:block" />
        </>
      ) : null}
      <span
        aria-hidden="true"
        className="marker-gloss absolute inset-0 flex items-center justify-center rounded-full shadow-float"
      >
        {iconFailed ? (
          <Icon className={cn("text-ink", selected ? "size-6" : "size-5")} strokeWidth={2} />
        ) : (
          <img
            src={`/icons/${category}.png`}
            alt=""
            draggable={false}
            onError={() => setIconFailed(true)}
            className={cn("object-contain transition-[width,height] duration-[180ms]", selected ? "size-9" : "size-7")}
          />
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-0 rounded-full",
          selected ? "border-4" : "border-[3px]",
          hazard ? "border-dashed border-flag-blue" : RING[status],
        )}
      />
      <span
        aria-hidden="true"
        className="absolute -right-2 -bottom-1 inline-flex h-[18px] items-center gap-0.5 rounded-full bg-ink px-1.5 text-[10px] leading-none font-semibold whitespace-nowrap text-white ring-2 ring-white"
      >
        {status === "crew_assigned" ? <Wrench className="size-2.5" strokeWidth={2.5} /> : null}
        {age}
      </span>
      {disputed ? (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 inline-flex size-[18px] items-center justify-center rounded-full bg-flag-red text-[11px] leading-none font-extrabold text-white ring-2 ring-white"
        >
          !
        </span>
      ) : null}
    </button>
  );
}
