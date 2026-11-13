/**
 * Resident-facing status for a report's block: "The City scheduled this repair for May 2027."
 * Only once the City PUBLISHES its schedule (SPEC §7.4). Month and treatment only, never dollars.
 * Reads the shared plan store, which syncs live across tabs (and via Supabase once applied).
 */
import { scheduledForMarker, usePlan } from "@/lib/plan-store";
import { blockForMarker } from "@/lib/blocks";

export type Scheduled = { month: string; treatmentLabel: string; daysOnSite: number };

export function useScheduledForMarker(markerId: string | undefined): Scheduled | null {
  const plan = usePlan();
  if (!markerId) return null;
  const s = scheduledForMarker(plan, markerId);
  if (!s) return null;
  return { ...s, daysOnSite: blockForMarker(markerId)?.draft.daysOnSite ?? 1 };
}
