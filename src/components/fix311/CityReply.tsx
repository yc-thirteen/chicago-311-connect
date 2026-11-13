import { motion } from "motion/react";
import { Landmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { WARD } from "@/lib/config";
import { HonestyTag } from "./HonestyTag";

/** A ward staff message to the neighbors on a report. Always tagged "Simulated" in the demo. */
export function CityReply({
  message,
  time,
  author = "Ward office staff",
  className,
}: {
  message: string;
  time: string;
  author?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.24 }}
      className={cn("rounded-card rounded-tl-[4px] border-l-[3px] border-lake bg-white px-3.5 py-3 ring-1 ring-hairline ring-inset", className)}
    >
      <div className="flex items-start gap-2.5">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-lake text-white" aria-hidden="true">
          <Landmark className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body-strong leading-tight whitespace-nowrap text-ink">Ward {WARD} office</span>
          <span className="block text-caption whitespace-nowrap text-steel">{time}</span>
        </span>
        <HonestyTag kind="simulated" />
      </div>
      <p className="mt-2 text-body text-ink">{message}</p>
      <p className="mt-1 text-caption text-steel">{author}</p>
    </motion.div>
  );
}
