import { AnimatePresence, motion } from "motion/react";
import { CheckCheck, ListPlus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { Plan, PlanItem } from "@/lib/plan-store";
import { BLOCKS } from "@/lib/ward";
import { topCategory } from "@/lib/drafts";
import { useAiCallsToday } from "@/lib/ai/client";
import { HonestyTag } from "./HonestyTag";

/** Right column (SPEC §7.4): the 2027 plan works like a shopping cart. */
export function PlanCart({
  plan,
  selectedBlockId,
  aiCallsWhilePlanning,
  onOpen,
  onRemove,
  onHover,
  onFill,
  onPublish,
  onClear,
}: {
  plan: Plan;
  selectedBlockId: string | null;
  aiCallsWhilePlanning: number;
  onOpen: (blockId: string) => void;
  onRemove: (blockId: string) => void;
  onHover: (blockId: string | null) => void;
  onFill: () => void;
  onPublish: () => void;
  onClear: () => void;
}) {
  const total = plan.items.reduce((s, i) => s + i.amount, 0);
  const today = useAiCallsToday();
  const unpublished = plan.items.filter((i) => i.status !== "published").length;
  const allPublished = plan.items.length > 0 && unpublished === 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-title-2 whitespace-nowrap text-ink">
            2027 plan <HonestyTag kind="simulated" />
          </h2>
          <p className="text-caption text-steel">{allPublished ? "Published to residents" : plan.publishedAt ? `${unpublished} not published yet` : "Draft"}</p>
        </div>
        <Button variant="outline" onClick={onFill} aria-label="Fill by priority" title="Fill by priority" className="h-11 shrink-0 gap-1.5 px-3">
          <ListPlus className="size-4" aria-hidden="true" />
          <span className="hidden xl:inline">Fill by priority</span>
          <span className="xl:hidden">Fill</span>
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {plan.items.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-body-strong text-ink">No repairs in the plan yet</p>
            <p className="mt-1 text-caption text-steel">Click a block on the map and add it, or fill by priority.</p>
          </div>
        ) : (
          <ol className="divide-y divide-hairline">
            <AnimatePresence initial={false}>
              {plan.items.map((i) => (
                <PlanRow
                  key={i.blockId}
                  item={i}
                  selected={i.blockId === selectedBlockId}
                  onOpen={() => onOpen(i.blockId)}
                  onRemove={() => onRemove(i.blockId)}
                  onHover={(on) => onHover(on ? i.blockId : null)}
                />
              ))}
            </AnimatePresence>
          </ol>
        )}
      </div>

      <div className="border-t border-hairline px-4 py-3">
        <div className="flex items-baseline justify-between">
          <span className="text-caption text-steel">
            {plan.items.length.toLocaleString("en-US")} {plan.items.length === 1 ? "repair" : "repairs"}
          </span>
          <span className="text-title-2 text-ink">{money(total)}</span>
        </div>
        <div className="mt-2.5 flex gap-2">
          <Button className="h-11 flex-1" disabled={unpublished === 0} onClick={onPublish}>
            {allPublished ? (
              <>
                <CheckCheck aria-hidden="true" /> Plan published
              </>
            ) : (
              "Publish plan"
            )}
          </Button>
          <Button variant="outline" className="h-11" disabled={plan.items.length === 0} onClick={onClear}>
            Clear plan
          </Button>
        </div>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-steel">
          <span>
            AI calls while planning: <span className="font-semibold text-ink tabular-nums">{aiCallsWhilePlanning.toLocaleString("en-US")}</span>
          </span>
          <span title="All AI calls in this ward today: photo reads, safety checks, drafts, briefs">
            AI calls today: <span className="font-semibold text-ink tabular-nums">{today.label}</span>
          </span>
        </p>
      </div>
    </div>
  );
}

function PlanRow({ item, selected, onOpen, onRemove, onHover }: { item: PlanItem; selected: boolean; onOpen: () => void; onRemove: () => void; onHover: (on: boolean) => void }) {
  const block = BLOCKS.find((b) => b.id === item.blockId);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 16 }}
      transition={{ type: "spring", stiffness: 170, damping: 26 }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={cn("flex items-center gap-2.5 px-4 py-2.5", selected && "bg-sky")}
    >
      <img src={`/icons/${block ? topCategory(block) : "pothole"}.png`} alt="" className="size-7 shrink-0" />
      <button type="button" onClick={onOpen} className="min-h-11 min-w-0 flex-1 text-left">
        <span className="line-clamp-2 text-body-strong leading-snug text-ink" title={block?.label ?? block?.name ?? item.blockId}>{block?.label ?? block?.name ?? item.blockId}</span>
        <span className="block text-caption text-steel">
          {item.variant === "patch" ? "Patch only, " : ""}
          {item.month}
          {item.status === "published" ? ", published" : ""}
        </span>
      </button>
      <span className="shrink-0 text-body-strong text-ink tabular-nums">{money(item.amount)}</span>
      <Button variant="ghost" size="icon" className="size-11 shrink-0 text-steel" aria-label={`Remove ${block?.name ?? "block"} from plan`} onClick={onRemove}>
        <X />
      </Button>
    </motion.li>
  );
}
