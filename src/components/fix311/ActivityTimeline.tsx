import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Flag,
  Landmark,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NEIGHBORS } from "@/lib/demo-content";
import { Button } from "@/components/ui/button";
import { Avatar, NeighborStack } from "./NeighborStack";
import { CityReply } from "./CityReply";
import { DemoPhoto } from "./DemoPhoto";
import { HonestyTag } from "./HonestyTag";

type Audience = "resident" | "city";

function Node({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return (
    <span
      className={cn(
        "relative z-10 inline-flex size-7 shrink-0 items-center justify-center rounded-full",
        className,
      )}
      aria-hidden="true"
    >
      <Icon className="size-3.5" strokeWidth={2.5} />
    </span>
  );
}

function Step({
  icon,
  node,
  last,
  children,
}: {
  icon: LucideIcon;
  node: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last ? (
        <span
          aria-hidden="true"
          className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-hairline"
        />
      ) : null}
      <Node icon={icon} className={node} />
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </li>
  );
}

export type TimelineScheduled = { month: string; treatment: string; daysOnSite: number };

/**
 * The hero report's story, told the same way in both apps (S Woodlawn Ave & E 58th St):
 * reported → neighbors joined → ward reply → City marked it complete → neighbors dispute it →
 * (once funded) the ward's scheduled reply and the repair → neighbors confirm.
 * Residents read it; staff reply from the console. No dollar amounts: residents see status only.
 */
export function ActivityTimeline({
  audience,
  showTitle = true,
  scheduled,
  neighbors = 8,
  className,
}: {
  audience: Audience;
  /** The report this timeline belongs to; the conversation thread is loaded for it. */
  reportId?: string | undefined;
  /** Hide the card title when the page already names the report. */
  showTitle?: boolean | undefined;
  /** Set when the ward has funded this block: adds the scheduled reply and repair step. */
  scheduled?: TimelineScheduled | undefined;
  /** Live count of people on this report (the reporter included), so every screen agrees. */
  neighbors?: number | undefined;
  className?: string | undefined;
}) {
  const n = Math.max(1, Math.round(neighbors));
  const people = `${n.toLocaleString("en-US")} ${n === 1 ? "neighbor" : "neighbors"}`;
  const joined = Math.max(0, n - 1);
  const maya = NEIGHBORS[0]!;
  // Staff replies typed in the console: local and Simulated (no AI, no real message sent).
  const [replies, setReplies] = useState<string[]>([]);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className={className}>
      {showTitle ? (
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-title-2 text-balance text-ink">Pothole on S Woodlawn Ave</h3>
          <HonestyTag kind="simulated" />
        </div>
      ) : null}
      <ol>
        <Step icon={Flag} node="bg-flag-red text-white">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-body-strong text-ink">
                <Avatar person={maya} size={22} />
                Maya R. reported it
              </p>
              <p className="text-caption text-steel">Tue, Oct 20, 7:42 am</p>
            </div>
            <DemoPhoto
              photo="potholeBefore"
              showLabel={false}
              className="size-14 shrink-0 rounded-tile"
            />
          </div>
        </Step>

        <Step icon={Users} node="bg-marigold text-ink">
          <p className="text-body-strong text-ink">{joined.toLocaleString("en-US")} {joined === 1 ? "neighbor" : "neighbors"} joined</p>
          <p className="text-caption text-steel">Oct 20 to Oct 30</p>
          <div className="mt-2 flex items-center gap-3">
            <NeighborStack people={NEIGHBORS.slice(1, 5)} total={7} size={28} sentence={false} />
            <div className="flex gap-1">
              {(["neighbor1", "neighbor3"] as const).map((k) => (
                <DemoPhoto key={k} photo={k} showLabel={false} className="size-10 rounded-input" />
              ))}
            </div>
          </div>
        </Step>

        <Step icon={Landmark} node="bg-lake text-white">
          <CityReply
            time="Mon, Oct 26"
            message="Thanks, everyone. CDOT has this on the patch list."
          />
        </Step>

        <Step icon={Check} node="bg-flag-blue text-ink">
          <p className="text-body-strong text-ink">City marked it complete</p>
          <p className="text-caption text-steel">Mon, Nov 2</p>
        </Step>

        <Step icon={AlertTriangle} node="bg-flag-red text-white">
          <p className="text-body-strong text-ink">3 neighbors sent "still broken" photos</p>
          <p className="text-caption text-steel">Nov 3 to Nov 9</p>
          <div className="mt-2 flex gap-1">
            {(["neighbor2", "neighbor1"] as const).map((k) => (
              <DemoPhoto key={k} photo={k} showLabel={false} className="size-10 rounded-input" />
            ))}
          </div>
        </Step>

        {scheduled ? (
          <>
            <Step icon={Landmark} node="bg-lake text-white">
              <CityReply
                time="Today"
                message={`Your ward scheduled this repair for ${scheduled.month}.`}
              />
            </Step>
            <Step icon={Wrench} node="bg-ink text-white">
              <p className="text-body-strong text-ink">{scheduled.treatment} scheduled</p>
              <p className="text-caption text-steel">
                {scheduled.month}, {scheduled.daysOnSite}{" "}
                {scheduled.daysOnSite === 1 ? "day" : "days"} on site
              </p>
            </Step>
          </>
        ) : null}

        {replies.map((text, i) => (
          <Step key={i} icon={Landmark} node="bg-lake text-white">
            <CityReply time="Just now" message={text} />
          </Step>
        ))}

        <Step icon={CheckCheck} node="bg-white text-steel ring-2 ring-hairline ring-inset" last>
          {audience === "resident" ? (
            scheduled ? (
              <>
                <p className="text-body-strong text-ink">Neighbors confirm the fix</p>
                <p className="text-caption text-steel">
                  We'll ask you for a photo after {scheduled.month}
                </p>
              </>
            ) : (
              <>
                <p className="text-body-strong text-ink">Waiting on the ward office</p>
                <p className="text-caption text-steel">{people} asked for a lasting fix</p>
              </>
            )
          ) : (
            <>
              <p className="text-body-strong text-ink">
                {scheduled ? "Neighbors confirm the fix" : "Waiting on the ward office"}
              </p>
              <p className="text-caption text-steel">
                {scheduled
                  ? `${people} get a photo check after ${scheduled.month}`
                  : `${people} asked for a lasting fix`}
              </p>
              {draft === null ? (
                <div className="mt-2.5 flex gap-2">
                  <Button
                    onClick={() =>
                      setDraft("Thanks for the photos. We're looking at a full fix for this block.")
                    }
                  >
                    Reply to {people}
                  </Button>
                </div>
              ) : (
                <form
                  className="mt-2.5 space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draft.trim()) setReplies((r) => [...r, draft.trim()]);
                    setDraft(null);
                  }}
                >
                  <label htmlFor="ward-reply" className="sr-only">
                    Reply to {people}
                  </label>
                  <textarea
                    id="ward-reply"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={3}
                    className="w-full rounded-input border border-hairline bg-white px-3 py-2 text-body text-ink"
                  />
                  <div className="flex items-center gap-2">
                    <Button type="submit">Send reply</Button>
                    <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                      Cancel
                    </Button>
                    <HonestyTag kind="simulated" className="ml-auto" />
                  </div>
                </form>
              )}
            </>
          )}
        </Step>
      </ol>
    </div>
  );
}
