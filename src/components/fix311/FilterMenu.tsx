import { useState } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Check, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePhoneFrame } from "@/lib/phone-frame";

export type FilterOption = { value: string; label: string; icon?: string | undefined };

/**
 * One "Filter" button that replaces a row of chips over the map (DESIGN: ≤ 3 floating
 * elements). A count badge shows how many filters are on; "All" clears them.
 * `value` = the selected option values; an empty array means "All".
 * Shared by the resident map (inside the phone frame) and the Government Console.
 */
export function FilterMenu({
  options,
  value,
  onChange,
  allLabel = "All",
  className,
}: {
  options: FilterOption[];
  value: string[];
  onChange: (v: string[]) => void;
  allLabel?: string | undefined;
  className?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  // Inside the desktop phone frame, portal into the frame so the menu doesn't escape it.
  const frame = usePhoneFrame();
  const active = value.filter((v) => options.some((o) => o.value === v));
  const count = active.length;

  const toggle = (v: string) => onChange(active.includes(v) ? active.filter((x) => x !== v) : [...active, v]);

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label={count ? `Filter, ${count} on` : "Filter"}
          className={cn(
            "inline-flex h-11 min-w-11 items-center gap-2 rounded-button bg-white px-3.5 text-body-strong text-ink shadow-float transition-colors hover:bg-sky data-[state=open]:bg-sky",
            className,
          )}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filter
          {count ? (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-lake px-1.5 text-[11px] leading-none font-bold text-white">
              {count}
            </span>
          ) : null}
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal container={frame ?? undefined}>
        <PopoverPrimitive.Content
          aria-label="Filter reports"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-60 rounded-card bg-popover p-1.5 text-popover-foreground shadow-float outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div role="menu" aria-label="Filter reports">
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={count === 0}
              onClick={() => onChange([])}
              className="flex h-11 w-full items-center gap-2.5 rounded-input px-2.5 text-left text-body-strong text-ink hover:bg-muted"
            >
              <span className="size-6 shrink-0" aria-hidden="true" />
              <span className="flex-1">{allLabel}</span>
              {count === 0 ? <Check className="size-4 text-lake" aria-hidden="true" /> : null}
            </button>
            <div role="separator" className="my-1 h-px bg-hairline" />
            {options.map((o) => {
              const on = active.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={on}
                  onClick={() => toggle(o.value)}
                  className="flex h-11 w-full items-center gap-2.5 rounded-input px-2.5 text-left text-body text-ink hover:bg-muted"
                >
                  {o.icon ? (
                    <img src={o.icon} alt="" className="size-6 shrink-0 object-contain" />
                  ) : (
                    <span className="size-6 shrink-0" aria-hidden="true" />
                  )}
                  <span className="flex-1">{o.label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-flex size-5 items-center justify-center rounded-[5px] ring-1 ring-inset",
                      on ? "bg-lake text-white ring-lake" : "bg-white ring-hairline",
                    )}
                  >
                    {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
