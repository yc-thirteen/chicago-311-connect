import { CheckCheck, Flag, Landmark, Users, Wrench, type LucideIcon } from "lucide-react";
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
    <span className={cn("relative z-10 inline-flex size-7 shrink-0 items-center justify-center rounded-full", className)} aria-hidden="true">
      <Icon className="size-3.5" strokeWidth={2.5} />
    </span>
  );
}

function Step({ icon, node, last, children }: { icon: LucideIcon; node: string; last?: boolean; children: React.ReactNode }) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last ? <span aria-hidden="true" className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-hairline" /> : null}
      <Node icon={icon} className={node} />
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </li>
  );
}

/**
 * One report's story, told the same way in both apps: resident report → neighbors joined →
 * city reply → repair scheduled → verify. Residents act on the last step; staff reply.
 */
export function ActivityTimeline({ audience, className }: { audience: Audience; className?: string | undefined }) {
  const maya = NEIGHBORS[0]!;
  return (
    <div className={className}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <h3 className="text-title-2 text-balance text-ink">Pothole on S Woodlawn Ave</h3>
        <HonestyTag kind="simulated" />
      </div>
      <ol>
        <Step icon={Flag} node="bg-flag-red text-white">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-body-strong text-ink">
                <Avatar person={maya} size={22} />
                Maya R. reported it
              </p>
              <p className="text-caption text-steel">Tue, Nov 3, 7:42 am</p>
            </div>
            <DemoPhoto photo="potholeBefore" showLabel={false} className="size-14 shrink-0 rounded-tile" />
          </div>
        </Step>

        <Step icon={Users} node="bg-marigold text-ink">
          <p className="text-body-strong text-ink">7 neighbors joined</p>
          <p className="text-caption text-steel">Nov 3 to Nov 10</p>
          <div className="mt-2 flex items-center gap-3">
            <NeighborStack people={NEIGHBORS.slice(1, 5)} total={7} size={28} sentence={false} />
            <div className="flex gap-1">
              {(["neighbor1", "neighbor2", "neighbor3"] as const).map((k) => (
                <DemoPhoto key={k} photo={k} showLabel={false} className="size-10 rounded-input" />
              ))}
            </div>
          </div>
        </Step>

        <Step icon={Landmark} node="bg-lake text-white">
          <CityReply
            time="Wed, Nov 11"
            message="Thanks, everyone. CDOT has this on the patch list. We're also pricing a full resurfacing for this block."
          />
        </Step>

        <Step icon={Wrench} node="bg-ink text-white">
          <p className="text-body-strong text-ink">Repair scheduled</p>
          <p className="text-caption text-steel">CDOT patch crew, Mon, Nov 16</p>
        </Step>

        <Step icon={CheckCheck} node="bg-white text-steel ring-2 ring-hairline ring-inset" last>
          {audience === "resident" ? (
            <>
              <p className="text-body-strong text-ink">Is it fixed?</p>
              <p className="text-caption text-steel">Add a photo after Nov 16</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Button variant="outline">It's fixed</Button>
                <Button variant="outline" className="text-flag-red">
                  Still broken
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-body-strong text-ink">Waiting on neighbors</p>
              <p className="text-caption text-steel">8 neighbors get a photo check on Nov 16</p>
              <div className="mt-2.5 flex gap-2">
                <Button>Reply to 8 neighbors</Button>
                <Button variant="outline">Reschedule</Button>
              </div>
            </>
          )}
        </Step>
      </ol>
    </div>
  );
}
