/**
 * Typical days to close per City request type: the median of (closed_date − created_date) for
 * completed, non-duplicate 311 requests created since 2025-11-12 within 2.5 km of Harper Center.
 * Label in the UI: "City of Chicago data".
 *
 * Source: Chicago Data Portal, 311 Service Requests (v6vf-nfxy), fetched 2026-11-12.
 *   $select = sr_type, created_date, closed_date
 *   $where  = status='Completed' AND duplicate=false AND closed_date IS NOT NULL
 *             AND created_date > '2025-11-12T00:00:00'
 *             AND within_circle(location, 41.7886, -87.5955, 2500) AND sr_type in (…)
 * 4,991 rows. n = number of closed requests behind each median.
 */
export const TYPICAL_DAYS_SOURCE = "City of Chicago data" as const;
export const TYPICAL_DAYS_FETCHED = "2026-11-12";

export const TYPICAL_DAYS: Record<string, { medianDays: number; n: number }> = {
  "Pothole in Street Complaint": { medianDays: 7.03, n: 743 },
  "Alley Pothole Complaint": { medianDays: 10.91, n: 61 },
  "Street Light Out Complaint": { medianDays: 3.77, n: 844 },
  "Fly Dumping Complaint": { medianDays: 5.73, n: 298 },
  "Rodent Baiting/Rat Complaint": { medianDays: 3.02, n: 702 },
  "Graffiti Removal Request": { medianDays: 0.49, n: 559 },
  "Ice and Snow Removal Request": { medianDays: 0.19, n: 264 },
  "Sidewalk Inspection Request": { medianDays: 188.23, n: 29 },
  "Tree Debris Clean-Up Request": { medianDays: 3.46, n: 1140 },
  "Water On Street Complaint": { medianDays: 1.38, n: 351 },
};

export function typicalDaysFor(srType: string | null | undefined): number | null {
  return srType ? (TYPICAL_DAYS[srType]?.medianDays ?? null) : null;
}

/** "usually 7", "usually same day", "usually 2". Forced en-US formatting. */
export function usuallyLabel(days: number) {
  if (days < 1) return "usually same day";
  return `usually ${Math.round(days).toLocaleString("en-US")}`;
}
