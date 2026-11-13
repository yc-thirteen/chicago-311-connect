/**
 * Priority facts for the demo reports (Simulated). Keyed by marker id; coordinates, status and
 * neighbor counts come from the markers themselves (src/lib/demo-content.ts) so there is one
 * source of truth. `severity` + `hazardTo` stand in for what analyze-photo reads at intake.
 *
 * Demo story: m1, the disputed pothole at S Woodlawn Ave & E 58th St (next to Harper Center), is
 * the top urgent item: City marked it complete, 3 neighbors sent "still broken" photos, and it has
 * been open 23 days when potholes here usually close in 7. The ice on S Lake Park Ave is the
 * second urgent item: a main road during the (simulated) winter weather advisory.
 */
import type { Category, DemoMarker, ReportStatus } from "./demo-content";
import { placesNear } from "./places";
import { typicalDaysFor } from "./typical-days";
import type { HazardTo, PriorityInput } from "./priority";

export type PrioritySeed = {
  severity: number;
  hazardTo: HazardTo;
  srType: string;
  daysOpen: number;
  stillBrokenVerifications?: number;
  /** Used when the marker has no petition field. */
  signatures?: number;
  onArterial?: boolean;
  /** Only for the hero report while the marker data catches up (team decision 2026-11-12). */
  statusOverride?: ReportStatus;
};

/** Simulated NWS alert for the demo (SPEC §8). The live weather-alerts function replaces it. */
export const DEMO_WEATHER_ALERT = {
  active: true,
  headline: "Winter weather advisory until 6 pm",
  source: "Simulated" as const,
};

export const PRIORITY_SEED: Record<string, PrioritySeed> = {
  m1: {
    severity: 4,
    hazardTo: "bikes", // curb lane on a bike route
    srType: "Pothole in Street Complaint",
    daysOpen: 23,
    stillBrokenVerifications: 3,
    signatures: 7,
    statusOverride: "disputed",
  },
  m2: { severity: 2, hazardTo: "pedestrians", srType: "Street Light Out Complaint", daysOpen: 5 }, // dark crosswalk
  m3: { severity: 3, hazardTo: "cars", srType: "Pothole in Street Complaint", daysOpen: 1 },
  m4: { severity: 2, hazardTo: "pedestrians", srType: "Fly Dumping Complaint", daysOpen: 1 },
  m5: { severity: 1, hazardTo: "pedestrians", srType: "Graffiti Removal Request", daysOpen: 9 },
  m6: { severity: 3, hazardTo: "cars", srType: "Ice and Snow Removal Request", daysOpen: 4 / 24, onArterial: true },
  m7: { severity: 2, hazardTo: "pedestrians", srType: "Rodent Baiting/Rat Complaint", daysOpen: 3 },
};

/** Fallback for reports without a seed (new resident reports, road work, voice reports). */
export const DEFAULT_PRIORITY_BY_CATEGORY: Partial<Record<Category, Omit<PrioritySeed, "daysOpen">>> = {
  pothole: { severity: 3, hazardTo: "cars", srType: "Pothole in Street Complaint" },
  streetlight: { severity: 2, hazardTo: "pedestrians", srType: "Street Light Out Complaint" },
  trash: { severity: 2, hazardTo: "pedestrians", srType: "Fly Dumping Complaint" },
  rodents: { severity: 2, hazardTo: "pedestrians", srType: "Rodent Baiting/Rat Complaint" },
  graffiti: { severity: 1, hazardTo: "pedestrians", srType: "Graffiti Removal Request" },
  ice: { severity: 3, hazardTo: "cars", srType: "Ice and Snow Removal Request" },
  snow: { severity: 3, hazardTo: "cars", srType: "Ice and Snow Removal Request" },
  sidewalk: { severity: 2, hazardTo: "pedestrians", srType: "Sidewalk Inspection Request" },
  tree: { severity: 2, hazardTo: "cars", srType: "Tree Debris Clean-Up Request" },
  flooding: { severity: 3, hazardTo: "cars", srType: "Water On Street Complaint" },
};

const DAY_MS = 86_400_000;

/**
 * Build ranking inputs from map markers. Closed reports (verified_fixed) and planned road work
 * (a crew is already on the street) are left out, the same filters the SQL view applies.
 * `now` is injectable for tests.
 */
export function priorityInputsFor(
  markers: DemoMarker[],
  opts: { weatherAlertActive?: boolean; now?: number } = {},
): PriorityInput[] {
  const now = opts.now ?? Date.now();
  const alert = opts.weatherAlertActive ?? DEMO_WEATHER_ALERT.active;
  return markers
    .map((m): PriorityInput | null => {
      const seed = PRIORITY_SEED[m.id];
      const base = seed ?? DEFAULT_PRIORITY_BY_CATEGORY[m.category];
      const status = seed?.statusOverride ?? m.status;
      if (status === "verified_fixed" || m.kind === "road_work") return null;
      const daysOpen = seed?.daysOpen ?? (m.createdAt ? Math.max(0, (now - m.createdAt) / DAY_MS) : 0);
      const srType = base?.srType ?? null;
      return {
        id: m.id,
        category: m.category,
        status,
        severity: base?.severity ?? null,
        hazardTo: base?.hazardTo ?? null,
        // Saved by safety-score on the report row (null until scored); the danger input.
        safetyScore: (m as DemoMarker & { safetyScore?: number | null }).safetyScore ?? null,
        srType,
        daysOpen,
        typicalDays: typicalDaysFor(srType),
        neighbors: m.neighbors,
        signatures: m.petition?.signatures ?? seed?.signatures ?? 0,
        stillBrokenVerifications: seed?.stillBrokenVerifications ?? 0,
        nearPlaces: placesNear(m),
        onArterial: seed?.onArterial ?? false,
        weatherAlertActive: alert,
      };
    })
    .filter((x): x is PriorityInput => x !== null);
}
