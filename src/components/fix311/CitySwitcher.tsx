import { useId } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ABOUT, type ExpansionCity } from "@/content/about";
import { cn } from "@/lib/utils";

const NEXT_HINT = "Coming next: same app, their open 311 data";

/** "Pilot" lake blue, "Next" neutral (outlined). Always text, never color alone. */
function Badge({ status, onInk = false }: { status: ExpansionCity["status"]; onInk?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-chip px-1.5 text-[11px] leading-none font-semibold",
        status === "Pilot"
          ? cn("bg-lake text-white", onInk && "ring-1 ring-white/25 ring-inset")
          : "bg-white text-ink ring-1 ring-hairline ring-inset",
      )}
    >
      {status}
    </span>
  );
}

/**
 * Console city switcher (SPEC §10) for the ink header: a "Chicago" chip with a separate "Pilot"
 * badge. New York City and San Francisco are listed with a "Next" badge and disabled.
 * City names only; no ward numbers.
 */
export function CitySwitcher({
  cities = ABOUT.nextSteps.cities,
  className,
}: {
  cities?: ExpansionCity[] | undefined;
  className?: string | undefined;
}) {
  const hintId = useId();
  const current = cities.find((c) => c.status === "Pilot") ?? cities[0];
  if (!current) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`City: ${current.name}, ${current.status}. Switch city`}
        className={cn(
          // 32 px chip to look at, 44 px to hit (invisible ::before).
          "relative inline-flex h-8 items-center gap-2 rounded-button bg-ink-2 pr-2 pl-3 text-body-strong text-white hover:bg-white/15 data-[state=open]:bg-white/15",
          "before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']",
          className,
        )}
      >
        {current.name}
        <Badge status={current.status} onInk />
        <ChevronDown className="size-4 text-white/70" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={8}
        className="w-[300px] rounded-card border-hairline p-1.5 shadow-float"
      >
        <DropdownMenuLabel className="px-2.5 pt-1.5 pb-1 text-caption font-semibold text-steel">
          Cities
        </DropdownMenuLabel>
        {cities.map((c) => {
          const next = c.status !== "Pilot";
          const selected = c.id === current.id;
          return (
            <DropdownMenuItem
              key={c.id}
              disabled={next}
              title={next ? NEXT_HINT : undefined}
              aria-describedby={next ? hintId : undefined}
              className={cn(
                "min-h-11 gap-2 rounded-input px-2.5 text-body",
                // Disabled stays readable (steel on white is 5.2:1) and still shows its title on hover.
                next
                  ? "text-steel data-[disabled]:pointer-events-auto data-[disabled]:cursor-not-allowed data-[disabled]:opacity-100"
                  : "text-ink",
              )}
            >
              <span className={cn("min-w-0 flex-1 truncate", selected && "font-semibold")}>
                {c.name}
              </span>
              <Badge status={c.status} />
              <span className="flex size-4 shrink-0 items-center justify-center">
                {selected ? <Check className="size-4 text-lake" aria-label="Current city" /> : null}
              </span>
            </DropdownMenuItem>
          );
        })}
        <p
          id={hintId}
          className="mt-1 border-t border-hairline px-2.5 pt-2 pb-1.5 text-caption text-steel"
        >
          {NEXT_HINT}.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
