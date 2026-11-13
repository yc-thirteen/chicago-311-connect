import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Landmark, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { markUpdatesSeen, type ThreadMessage } from "@/lib/comments-store";
import { formatThreadTime } from "@/lib/thread-rules";
import { HonestyTag } from "../HonestyTag";
import { OfficialTag } from "./ThreadItem";
import { useReportUpdates } from "./use-updates";

/**
 * "Update from the City" on a report this device is on: the newest official reply sent with
 * "Notify everyone on this report". Seeing it marks it seen (the marker badge goes); the banner
 * itself stays until dismissed or the view closes. Renders nothing when there is no update.
 */
export function CityUpdateBanner({ reportId, className }: { reportId: string; className?: string | undefined }) {
  const unseen = useReportUpdates(reportId);
  const [shown, setShown] = useState<ThreadMessage | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    setShown(null);
  }, [reportId]);

  useEffect(() => {
    if (!unseen.length) return;
    setShown(unseen[unseen.length - 1]!);
    markUpdatesSeen(unseen.map((m) => m.id));
  }, [unseen]);

  return (
    <AnimatePresence initial={false}>
      {shown ? (
        <motion.div
          key={shown.id}
          role="status"
          initial={reduce ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className={cn("flex gap-2.5 rounded-card border-l-[3px] border-lake bg-sky py-2.5 pr-1 pl-3", className)}
        >
          <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-lake text-white" aria-hidden="true">
            <Landmark className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-1.5">
              <span className="text-body-strong leading-tight text-ink">Update from the City</span>
              <OfficialTag />
              {shown.source !== "db" || shown.demoKey ? <HonestyTag kind="simulated" /> : null}
            </p>
            <p className="mt-1 line-clamp-2 text-body break-words text-ink">{shown.body}</p>
            <p className="mt-0.5 text-caption text-steel">
              City of Chicago · {formatThreadTime(shown.createdAt)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Dismiss the update from the City"
            onClick={() => setShown(null)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-steel hover:bg-white/70"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
