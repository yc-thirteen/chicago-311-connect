import { useId } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EXPANSION_CITIES, phaseOf, type ExpansionCity } from "@/content/about";
import { cn } from "@/lib/utils";

const NEXT_HINT = "Later cities follow the expansion plan";

/**
 * "Pilot" is solid lake; later phases are an outlined chip with the phase's dot (same ordinal
 * colors as the About map) and its label. Always text, never color alone.
 */
function Badge({ city, onInk = false }: { city: ExpansionCity; onInk?: boolean }) {
  const phase = phaseOf(city.phase);
  if (city.phase === "y1") {
    return (
      <span
        className={cn(
          "inline-flex h-5 shrink-0 items-center rounded-chip bg-lake px-1.5 text-[11px] leading-none font-semibold text-white",
          onInk && "ring-1 ring-white/25 ring-inset",
        )}
      >
        Pilot
      </span>
    );
  }
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-chip bg-white px-1.5 text-[11px] leading-none font-semibold whitespace-nowrap text-ink ring-1 ring-hairline ring-inset">
      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: phase.color }} />
      {phase.label}
    </span>
  );
}

/**
 * Console city switcher (SPEC §10) for the ink header: a "Chicago" chip with a "Pilot" badge.
 * The other cities are the About page's expansion plan, same order, disabled with their phase.
 */
export function CitySwitcher({
  cities = EXPANSION_CITIES,
  className,
}: {
  cities?: ExpansionCity[] | undefined;
  className?: string | undefined;
}) {
  const hintId = useId();
  const current = cities.find((c) => c.phase === "y1") ?? cities[0];
  if (!current) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        // Starts with the visible text word for word (WCAG 2.5.3, axe label-content-name-mismatch).
        aria-label={`${current.name} Pilot, switch city`}
        className={cn(
          // 32 px chip to look at, 44 px to hit (invisible ::before).
          "relative inline-flex h-8 items-center gap-2 rounded-button bg-ink-2 pr-2 pl-3 text-body-strong text-white hover:bg-white/15 data-[state=open]:bg-white/15",
          "before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']",
          className,
        )}
      >
        {current.name}{" "}
        <Badge city={current} onInk />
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
          const next = c.phase !== "y1";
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
                <span className="text-steel">, {c.state}</span>
              </span>
              <Badge city={c} />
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
