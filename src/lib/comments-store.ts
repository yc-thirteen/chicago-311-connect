/**
 * Report conversation thread store. STUB by the orchestrator: Subagent C owns this file and
 * implements it (Supabase `comments` table from docs/sql/007_comments.sql when present,
 * otherwise a local mock behind DB_FEATURES.comments in src/lib/config.ts).
 *
 * CONTRACT (other agents call these; keep the signatures):
 *   recordVerification — called by VerifyButtons (Subagent A) after a "Still broken" / "It's fixed"
 *   (or hazard "Still icy" / "Cleared") vote, so it shows in the thread.
 *   recordJoin — called wherever a +1 ("I'm on this too") happens, so it shows as a compact event.
 */

export type VerificationEvent = {
  reportId: string;
  verdict: "fixed" | "still_broken";
  /** Photo as a URL or data URL, or null for "No photo". */
  photoUrl: string | null;
  /** The AI check, when it ran: same shape as VerificationResult["ai"] in src/lib/ai/client.ts. */
  ai?: { label: string; stillVisible: boolean; chip: string } | null | undefined;
  /** True when the photo was the demo photo ("Use demo photo"). */
  demoPhoto?: boolean | undefined;
};

export type JoinEvent = { reportId: string; neighborsNow: number };

export function recordVerification(_e: VerificationEvent): void {
  // Implemented by Subagent C.
}

export function recordJoin(_e: JoinEvent): void {
  // Implemented by Subagent C.
}
