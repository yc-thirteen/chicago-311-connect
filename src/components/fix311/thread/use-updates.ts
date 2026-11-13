/**
 * City updates for this device: official replies posted with "Notify everyone on this report" on
 * reports this device reported, +1'd, voted on or commented on (rules: unseenUpdates() in
 * src/lib/thread-rules.ts). Drives the lake badge on the map marker, the "Heads up" peek bar and
 * "Your reports", and the "Update from the City" banner. In-app only: no email, no SMS.
 *
 * Live without reload: every source is a synced store (comments: BroadcastChannel/localStorage in
 * mock mode, Supabase realtime with 007; reports: my-reports + reports-store). SSR: no updates.
 */
import { useMemo } from "react";
import { useAllMessages, useSeenUpdates, type ThreadMessage } from "@/lib/comments-store";
import { useMyReports, type MyReport } from "@/lib/my-reports";
import { useReports, type Report } from "@/lib/reports-store";
import { engagementByReport, unseenUpdates, type DeviceActivity } from "@/lib/thread-rules";

export type CityUpdates = {
  /** Unseen updates per report, oldest first. */
  byReport: ReadonlyMap<string, ThreadMessage[]>;
  /** Total unseen updates. */
  count: number;
  /** The newest unseen update (any report). */
  latest: ThreadMessage | null;
  /** Reports this device is on (reported, +1'd, voted, commented). */
  engaged: ReadonlySet<string>;
};

const NONE: ThreadMessage[] = [];

/** Pure (exported for tests): everything this device did, per report. */
export function deviceActivity(reports: Report[], device: MyReport[], messages: ThreadMessage[]): DeviceActivity[] {
  const acts: DeviceActivity[] = [];
  for (const d of device) {
    if (d.kind === "new") acts.push({ reportId: d.id, at: d.createdAt });
    else if (d.parentId) acts.push({ reportId: d.parentId, at: d.createdAt });
  }
  for (const r of reports) {
    if (r.mine) acts.push({ reportId: r.id, at: r.createdAt });
    if (r.myVerification) acts.push({ reportId: r.id, at: r.myVerification.at });
  }
  // Comments, votes and +1 events posted from this device (the City's own replies don't count).
  for (const m of messages) if (m.mine && !m.official) acts.push({ reportId: m.reportId, at: m.createdAt });
  return acts;
}

export function useCityUpdates(): CityUpdates {
  const reports = useReports();
  const device = useMyReports();
  const messages = useAllMessages();
  const seen = useSeenUpdates();
  return useMemo(() => {
    const engagedAt = engagementByReport(deviceActivity(reports, device, messages));
    const byReport = unseenUpdates(messages, engagedAt, seen);
    let count = 0;
    let latest: ThreadMessage | null = null;
    for (const list of byReport.values()) {
      count += list.length;
      const last = list[list.length - 1]!;
      if (!latest || last.createdAt > latest.createdAt) latest = last;
    }
    return { byReport, count, latest, engaged: new Set(engagedAt.keys()) };
  }, [reports, device, messages, seen]);
}

/** Unseen City updates on one report (stable empty array when none). */
export function useReportUpdates(reportId: string | undefined): ThreadMessage[] {
  const { byReport } = useCityUpdates();
  return (reportId && byReport.get(reportId)) || NONE;
}
