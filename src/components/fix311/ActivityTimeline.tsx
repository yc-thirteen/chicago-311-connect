import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Flag,
  Landmark,
  MessageCircle,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { HYDE_PARK_MARKERS, NEIGHBORS, type DemoMarker } from "@/lib/demo-content";
import { useReports, type Report } from "@/lib/reports-store";
import { usePlan } from "@/lib/plan-store";
import { useThread, type ThreadMessage } from "@/lib/comments-store";
import { HERO_ID, HERO_MILESTONES } from "@/lib/thread-seed";
import { formatThreadTime } from "@/lib/thread-rules";
import { Avatar } from "./NeighborStack";
import { DemoPhoto } from "./DemoPhoto";
import { HonestyTag } from "./HonestyTag";
import { ThreadItem } from "./thread/ThreadItem";
import { OfficialComposer, ResidentComposer } from "./thread/Composer";
import { scheduledLine, scheduledMessage } from "./use-scheduled";

type Audience = "resident" | "city";

function Node({ icon: Icon, className, small }: { icon: LucideIcon; className: string; small?: boolean | undefined }) {
  return (
    <span
      className={cn(
        "relative z-10 inline-flex shrink-0 items-center justify-center rounded-full",
        small ? "mx-1 mt-0.5 size-5" : "size-7",
        className,
      )}
      aria-hidden="true"
    >
      <Icon className={small ? "size-3" : "size-3.5"} strokeWidth={2.5} />
    </span>
  );
}

function Rail() {
  return <span aria-hidden="true" className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-hairline" />;
}

function Step({
  icon,
  node,
  last,
  small,
  animateIn,
  children,
}: {
  icon: LucideIcon;
  node: string;
  last?: boolean | undefined;
  small?: boolean | undefined;
  /** New entries (a message arriving live) fade in; the first render doesn't animate. */
  animateIn?: boolean | undefined;
  children: React.ReactNode;
}) {
  return (
    <motion.li
      initial={animateIn ? { opacity: 0, y: 4 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className={cn("relative flex gap-3", last ? "pb-0" : small ? "pb-4" : "pb-5")}
    >
      {!last ? <Rail /> : null}
      <Node icon={icon} className={node} small={small} />
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </motion.li>
  );
}

export type TimelineScheduled = {
  month: string;
  treatment: string;
  daysOnSite: number;
  /** Predicted cost from the published plan, "$112K" (public, like the month). */
  cost?: string | null | undefined;
};

type Item = {
  key: string;
  at: number;
  icon: LucideIcon;
  node: string;
  small?: boolean;
  body: React.ReactNode;
};

function nodeFor(m: ThreadMessage): Pick<Item, "icon" | "node" | "small"> {
  if (m.kind === "official_reply") return { icon: Landmark, node: "bg-lake text-white" };
  if (m.kind === "join") return { icon: Users, node: "bg-marigold-tint text-marigold-ink", small: true };
  if (m.kind === "verification")
    return m.verdict === "fixed"
      ? { icon: CheckCheck, node: "bg-fixed-green text-ink" }
      : { icon: AlertTriangle, node: "bg-flag-red text-white" };
  return { icon: MessageCircle, node: "bg-marigold text-ink" };
}

const HERO_FALLBACK = HYDE_PARK_MARKERS.find((m) => m.id === HERO_ID)!;

/**
 * A report's story and its conversation, told the same way in both apps: status milestones
 * (reported, City marked it complete, disputed, scheduled) and the thread (neighbor comments
 * with photos, "Still broken" / "It's fixed" checks with the AI chip, +1s, official City replies)
 * in one vertical timeline, oldest first. Residents get the neighbor composer; the console gets
 * the official one. Once the City publishes its schedule, both see the month and the predicted cost.
 */
export function ActivityTimeline({
  audience,
  reportId = HERO_ID,
  showTitle = true,
  scheduled,
  neighbors,
  collapse = false,
  composer = true,
  className,
}: {
  audience: Audience;
  /** The report this timeline belongs to; the conversation thread is loaded for it. Defaults to the hero. */
  reportId?: string | undefined;
  /** Hide the card title when the page already names the report. */
  showTitle?: boolean | undefined;
  /** Set when the City has scheduled this block: adds the scheduled reply and repair step. */
  scheduled?: TimelineScheduled | undefined;
  /** Live count of people on this report (the reporter included), so every screen agrees. */
  neighbors?: number | undefined;
  /** Show the first and the latest entries with "Show N earlier updates" in between (console). */
  collapse?: boolean | undefined;
  /** Show the composer under the thread. */
  composer?: boolean | undefined;
  className?: string | undefined;
}) {
  const reports = useReports();
  const report: Report | DemoMarker | undefined =
    reports.find((r) => r.id === reportId) ?? (reportId === HERO_ID ? HERO_FALLBACK : undefined);
  const thread = useThread(reportId);
  const plan = usePlan();
  const [expanded, setExpanded] = useState(false);
  const firstPaint = useRef(true);
  useEffect(() => {
    firstPaint.current = false;
  }, []);
  // Relative times ("5 min ago") refresh every minute; seeds use absolute dates (SSR-safe).
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  // Arriving from the sheet's conversation link: scroll here after the page's own scroll-to-top.
  useEffect(() => {
    if (window.location.hash !== "#conversation") return;
    const t = window.setTimeout(() => document.getElementById("conversation")?.scrollIntoView({ block: "start" }), 150);
    return () => window.clearTimeout(t);
  }, [reportId]);

  const n = Math.max(1, Math.round(neighbors ?? report?.neighbors ?? 1));
  const people = `${n.toLocaleString("en-US")} ${n === 1 ? "neighbor" : "neighbors"}`;
  const isHero = reportId === HERO_ID;
  const status = report?.status ?? "reported";
  const category = report?.category;
  const hazard = !!report?.hazard;
  // Seeds and messages kept only in this browser (no database yet) are demo data.
  const simulated = thread.some((m) => m.source !== "db" || m.demoKey !== null);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    if (isHero) {
      const maya = NEIGHBORS[0]!;
      for (const ms of HERO_MILESTONES) {
        const at = Date.parse(ms.at);
        if (ms.key === "reported") {
          out.push({
            key: "ms-reported",
            at,
            icon: Flag,
            node: "bg-flag-red text-white",
            body: (
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-body-strong text-ink">
                    <Avatar person={maya} size={22} />
                    {maya.name} reported it
                  </p>
                  <p className="text-caption text-steel">{formatThreadTime(at, now)}</p>
                </div>
                <DemoPhoto photo="potholeBefore" showLabel={false} className="size-14 shrink-0 rounded-tile" />
              </div>
            ),
          });
        } else if (ms.key === "city_complete" && (status === "city_complete" || status === "disputed" || status === "verified_fixed")) {
          out.push({
            key: "ms-complete",
            at,
            icon: Check,
            node: "bg-flag-blue text-ink",
            body: (
              <>
                <p className="text-body-strong text-ink">City marked it complete</p>
                <p className="text-caption text-steel">{formatThreadTime(at, now, false)}</p>
              </>
            ),
          });
        } else if (ms.key === "disputed" && status === "disputed") {
          out.push({
            key: "ms-disputed",
            at,
            icon: AlertTriangle,
            node: "bg-flag-red text-white",
            body: (
              <>
                <p className="text-body-strong text-ink">Neighbors disputed it</p>
                <p className="text-caption text-steel">City says done, neighbors' photos say still broken</p>
              </>
            ),
          });
        }
      }
    } else if (report) {
      const at = report.createdAt ?? now;
      const mine = "mine" in report && report.mine;
      const imported = "source" in report && report.source === "imported_311";
      out.push({
        key: "ms-reported",
        at,
        icon: Flag,
        node: "bg-flag-red text-white",
        body: (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-body-strong text-ink">
                {imported ? "Reported to 311" : mine ? "You reported it" : "A neighbor reported it"}
              </p>
              <p className="text-caption text-steel">{formatThreadTime(at, now, false)}</p>
              {imported ? <HonestyTag kind="city-data" className="mt-1" /> : null}
            </div>
            {report.photo ? (
              <DemoPhoto photo={report.photo} showLabel={false} className="size-14 shrink-0 rounded-tile" />
            ) : null}
          </div>
        ),
      });
    }

    for (const m of thread) {
      out.push({ key: m.id, at: m.createdAt, ...nodeFor(m), body: <ThreadItem m={m} audience={audience} category={category} now={now} /> });
    }

    if (scheduled) {
      const at = plan.publishedAt ?? now;
      out.push({
        key: "scheduled-reply",
        at,
        icon: Landmark,
        node: "bg-lake text-white",
        body: (
          <ThreadItem
            m={{
              id: "scheduled-reply",
              reportId,
              kind: "official_reply",
              author: "City of Chicago",
              body: scheduledMessage({ month: scheduled.month, costLabel: scheduled.cost ?? null }),
              photos: [],
              verdict: null,
              aiLabel: null,
              official: true,
              notifyAll: false,
              flagged: false,
              createdAt: at,
              source: "local",
              demoKey: null,
              mine: false,
            }}
            audience={audience}
            now={now}
          />
        ),
      });
      out.push({
        key: "scheduled-repair",
        at: at + 1,
        icon: Wrench,
        node: "bg-ink text-white",
        body: (
          <>
            <p className="text-body-strong text-ink">{scheduledLine({ month: scheduled.month, costLabel: scheduled.cost ?? null })}</p>
            <p className="text-caption text-steel">
              {scheduled.treatment}, {scheduled.daysOnSite} {scheduled.daysOnSite === 1 ? "day" : "days"} on site
            </p>
          </>
        ),
      });
    }
    return out.sort((a, b) => a.at - b.at);
  }, [isHero, report, thread, scheduled, plan.publishedAt, status, audience, category, now, reportId]);

  const hiddenCount = collapse && !expanded && items.length > 6 ? items.length - 5 : 0;
  const shown = hiddenCount ? [items[0]!, ...items.slice(items.length - 4)] : items;

  // Last step: what happens next.
  const fixed = status === "verified_fixed";
  const waitingOnCity = status === "disputed";
  const finalTitle = fixed
    ? "Fixed together"
    : scheduled
      ? "Neighbors confirm the fix"
      : waitingOnCity
        ? "Waiting on the City"
        : hazard
          ? "Neighbors confirm it's cleared"
          : status === "city_complete"
            ? "Is it fixed? Neighbors check"
            : "Neighbors confirm the fix";
  const finalCaption = fixed
    ? "Neighbors confirmed it with photos"
    : scheduled
      ? audience === "resident"
        ? `We'll ask you for a photo after ${scheduled.month}`
        : `${people} get a photo check after ${scheduled.month}`
      : waitingOnCity
        ? `${people} asked for a lasting fix`
        : status === "city_complete"
          ? "A photo from the spot settles it"
          : "We'll ask for a photo when the City marks it done";

  return (
    <div id="conversation" className={cn("scroll-mt-4", className)}>
      {showTitle ? (
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-title-2 text-balance text-ink">{isHero ? "Pothole on S Woodlawn Ave" : (report?.title ?? "Report")}</h3>
          {simulated ? <HonestyTag kind="simulated" /> : null}
        </div>
      ) : simulated ? (
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-caption text-steel">Neighbors and the City</p>
          <HonestyTag kind="simulated" />
        </div>
      ) : null}
      <ol aria-label="Updates and messages">
        {shown.map((it, i) => (
            <Fragment key={it.key}>
              <Step icon={it.icon} node={it.node} small={it.small} animateIn={!firstPaint.current}>
                {it.body}
              </Step>
              {hiddenCount && i === 0 ? (
                <li className="relative flex gap-3 pb-4">
                  <Rail />
                  <span className="mx-1 inline-flex size-5 shrink-0" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setExpanded(true)}
                    className="-my-2 inline-flex min-h-11 items-center text-body-strong text-lake hover:underline"
                  >
                    Show {hiddenCount.toLocaleString("en-US")} earlier updates
                  </button>
                </li>
              ) : null}
            </Fragment>
          ))}

        <Step
          icon={CheckCheck}
          node={fixed ? "bg-fixed-green text-ink" : "bg-white text-steel ring-2 ring-hairline ring-inset"}
          last
        >
          <p className={cn("text-body-strong", fixed ? "text-green-ink" : "text-ink")}>{finalTitle}</p>
          <p className="text-caption text-steel">{finalCaption}</p>
        </Step>
      </ol>

      {composer ? (
        <div className="mt-5 border-t border-hairline pt-4">
          {audience === "city" ? (
            <OfficialComposer reportId={reportId} people={people} />
          ) : (
            <ResidentComposer reportId={reportId} empty={thread.length === 0} />
          )}
        </div>
      ) : null}
    </div>
  );
}
