import * as SheetPrimitive from "@radix-ui/react-dialog";
import NumberFlow from "@number-flow/react";
import { CalendarDays, Check, Clock, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { SheetOverlay, SheetPortal } from "@/components/ui/sheet";
import { FUNDED_PROJECTS, WARD_MENU_BUDGET } from "@/lib/demo-content";
import { BLOCKS, estimate, type Block, type UnitKey } from "@/lib/ward";
import { fundBlock, useWardPlan } from "@/lib/ward-plan";
import { AiChip } from "./AiChip";
import { BudgetBar } from "./BudgetBar";
import { HonestyTag } from "./HonestyTag";

const MONEY_FORMAT = { style: "currency", currency: "USD", notation: "compact", maximumSignificantDigits: 3 } as const;

function Section({ n, title, children, className }: { n: number; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={`fix-${n}`} className={cn("border-b border-hairline px-6 py-5", className)}>
      <h3 id={`fix-${n}`} className="text-title-2 text-ink">
        {title}
      </h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/**
 * The city's signature moment: fix and fund one repair (team decision, SPEC §7.3).
 * Order: this year's budget → AI estimate for this repair → the budget after it.
 * Funding keeps the sheet open so the hatched segment turning solid and the number rolling are visible.
 */
export function FixSheet({
  block,
  quantities,
  open,
  onOpenChange,
}: {
  block: Block | undefined;
  quantities: Partial<Record<UnitKey, number>> | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const plan = useWardPlan();
  if (!block) return null;

  const order = plan.funded.find((f) => f.blockId === block.id);
  const qty = (order?.quantities as Partial<Record<UnitKey, number>> | undefined) ?? quantities ?? block.draft.quantities;
  const est = estimate(block.draft.treatment, qty);
  const amount = order?.amount ?? est.total;

  const committedProjects = [
    ...FUNDED_PROJECTS,
    ...plan.funded.map((f) => ({ id: f.blockId, name: BLOCKS.find((b) => b.id === f.blockId)?.name ?? f.blockId, amount: f.amount })),
  ];
  const committed = committedProjects.reduce((s, p) => s + p.amount, 0);
  const leftNow = WARD_MENU_BUDGET - committed;
  const leftAfter = order ? leftNow : leftNow - amount;
  const over = !order && amount > leftNow;
  const thisRepair = { id: block.id, name: block.name, amount };

  return (
    <SheetPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <SheetPortal>
        <SheetOverlay className="bg-ink/40" />
        <SheetPrimitive.Content
          className="fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-[480px] flex-col bg-card shadow-float transition ease-in-out data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=closed]:duration-300 data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=open]:duration-500"
        >
          <div className="flex items-start justify-between gap-3 border-b border-hairline px-6 pt-5 pb-4">
            <div className="min-w-0">
              <SheetPrimitive.Title className="text-title-1 text-ink">Fix {block.name}</SheetPrimitive.Title>
              <SheetPrimitive.Description className="mt-0.5 text-body text-steel">{block.draft.treatmentLabel}</SheetPrimitive.Description>
            </div>
            <SheetPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close">
                <X />
              </Button>
            </SheetPrimitive.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <Section n={1} title="This year's budget">
              <dl className="grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-caption text-steel">Menu budget</dt>
                  <dd className="text-title-2 text-ink">{money(WARD_MENU_BUDGET)}</dd>
                </div>
                <div>
                  <dt className="text-caption text-steel">Committed</dt>
                  <dd className="text-title-2 text-ink">
                    <NumberFlow value={committed} format={MONEY_FORMAT} locales="en-US" />
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-steel">Left now</dt>
                  <dd className="text-title-2 text-ink">
                    <NumberFlow value={leftNow} format={MONEY_FORMAT} locales="en-US" />
                  </dd>
                </div>
              </dl>
              <div className="mt-2 flex">
                <HonestyTag kind="simulated" />
              </div>
            </Section>

            <Section n={2} title="AI estimate for this repair">
              <div className="rounded-card bg-sky p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-caption text-steel">
                    Drafted from {block.residentPhotos} resident photos and {block.cityReports} City reports
                  </p>
                  <AiChip />
                </div>
                <p className="mt-1 text-data-xl text-ink">
                  {money(est.low)}–{money(est.high)}
                </p>
                <p className="text-body text-ink">
                  Most likely <span className="font-semibold">{money(amount)}</span>
                </p>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-steel">
                  <li className="flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden="true" />
                    {block.draft.daysOnSite} {block.draft.daysOnSite === 1 ? "day" : "days"} on site
                  </li>
                  <li className="flex items-center gap-1">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    {block.draft.window} window
                  </li>
                </ul>
              </div>
              <p className="mt-2 flex items-center gap-2 text-caption text-steel">
                Unit prices and calibration <HonestyTag kind="assumption" />
              </p>
              <p className="mt-3 text-body text-steel">
                <span className="font-semibold text-ink">
                  {block.draft.alternative.label} ≈ {money(block.draft.alternative.cost)}.
                </span>{" "}
                {block.draft.alternative.note}.
              </p>
            </Section>

            <Section n={3} title="After this repair" className="border-b-0">
              <BudgetBar total={WARD_MENU_BUDGET} projects={committedProjects} preview={thisRepair} figure={false} />
              <div className="mt-5">
                <p className="text-caption text-steel">{order ? "Left now" : "Left after this"}</p>
                <p className="text-data-xl text-ink">
                  <NumberFlow value={leftAfter} format={MONEY_FORMAT} locales="en-US" />
                </p>
              </div>
            </Section>
          </div>

          <div className="border-t border-hairline px-6 py-4">
            {order ? (
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-body-strong text-ink">
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-flag-blue text-ink" aria-hidden="true">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  Funded for {block.draft.month}
                </p>
                <SheetPrimitive.Close asChild>
                  <Button>Done</Button>
                </SheetPrimitive.Close>
              </div>
            ) : (
              <>
                {over ? <p className="mb-2 text-caption text-flag-red">More than the {money(leftNow)} left in this year's budget.</p> : null}
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    disabled={over}
                    onClick={() => {
                      fundBlock({ blockId: block.id, amount, quantities: qty as Record<string, number> });
                      toast("Funded", { description: `${block.name}, ${block.draft.month}` });
                    }}
                  >
                    Fund {money(amount)}
                  </Button>
                  <SheetPrimitive.Close asChild>
                    <Button variant="outline">Not now</Button>
                  </SheetPrimitive.Close>
                </div>
              </>
            )}
          </div>
        </SheetPrimitive.Content>
      </SheetPortal>
    </SheetPrimitive.Root>
  );
}
