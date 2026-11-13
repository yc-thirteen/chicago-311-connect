import { cn } from "@/lib/utils";
import { REPAIR_TYPE_LABEL, type RepairType } from "@/lib/repair-history";
import { TYPE_COLOR } from "@/lib/priority-queue";

/** Type dot + type name ("● Road"). The name is always shown, so identity never relies on color. */
export function TypeLabel({ type, className }: { type: RepairType; className?: string | undefined }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-caption text-steel", className)}>
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: TYPE_COLOR[type] }} />
      {REPAIR_TYPE_LABEL[type]}
    </span>
  );
}
