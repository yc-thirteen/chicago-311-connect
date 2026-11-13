import { cn } from "@/lib/utils";
import { useRemoteLive } from "@/lib/reports-store";

/** "Live" sync status, shown in the AI Priority Queue header. */
export function LiveDot() {
  const live = useRemoteLive();
  return (
    <span
      className="inline-flex items-center gap-1.5 text-caption text-steel"
      title={live ? "Synced through Supabase realtime" : "Synced between tabs in this browser"}
    >
      <span aria-hidden="true" className={cn("size-2 rounded-full", live ? "bg-fixed-green" : "bg-steel")} />
      {live ? "Live" : "Live in this browser"}
    </span>
  );
}
