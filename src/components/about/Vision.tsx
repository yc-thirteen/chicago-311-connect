import { CalendarCheck, Check, CheckCheck, CircleAlert, Users } from "lucide-react";
import type { Point } from "@/content/about";
import { cn } from "@/lib/utils";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { PointItem, Section } from "./primitives";

type Tone = "reported" | "community" | "city" | "done" | "fixed";

/** Status colors from DESIGN §2, each with its own glyph so color is never the only cue. */
const TONE: Record<Tone, { dot: string; Icon: typeof Check }> = {
  reported: { dot: "bg-flag-red text-white", Icon: CircleAlert },
  community: { dot: "bg-marigold text-ink", Icon: Users },
  city: { dot: "bg-ink text-white", Icon: CalendarCheck },
  done: { dot: "bg-flag-blue text-ink", Icon: Check },
  fixed: { dot: "bg-fixed-green text-ink", Icon: CheckCheck },
};

/**
 * Vision: two statements, then one public project trail from report to verified fix. The trail
 * is an illustration (tagged Simulated), drawn with the app's own status colors.
 */
export function Vision({
  points,
  trail,
}: {
  points: Point[];
  trail: { label: string; detail: string; tone: Tone }[];
}) {
  return (
    <Section id="vision" title="Vision" dek="Neighbors who talk to each other, and a City that shows its work.">
      <ul className="grid gap-8 sm:grid-cols-2 sm:gap-12">
        {points.map((p, i) => (
          <li key={p.title}>
            <PointItem point={p} tone={i === 0 ? "community" : "city"} />
          </li>
        ))}
      </ul>

      <figure className="mt-12 rounded-card bg-white p-5 ring-1 ring-hairline sm:p-7">
        <figcaption className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-body-strong text-ink">One repair, followed in public</span>
          <HonestyTag kind="simulated" />
        </figcaption>
        <ol className="mt-6 grid gap-5 md:grid-cols-5 md:gap-3">
          {trail.map((s, i) => {
            const { dot, Icon } = TONE[s.tone];
            const last = i === trail.length - 1;
            return (
              <li key={s.label} className="relative grid grid-cols-[32px_minmax(0,1fr)] gap-3 md:block">
                {last ? null : (
                  <>
                    {/* Vertical connector on phones, horizontal on wide screens. */}
                    <span aria-hidden="true" className="absolute top-8 bottom-[-20px] left-[15px] w-0.5 bg-hairline md:hidden" />
                    <span aria-hidden="true" className="absolute top-[15px] right-[-12px] left-10 hidden h-0.5 bg-hairline md:block" />
                  </>
                )}
                <span
                  aria-hidden="true"
                  className={cn("relative inline-flex size-8 items-center justify-center rounded-full ring-4 ring-white", dot)}
                >
                  <Icon className="size-4" strokeWidth={2.5} />
                </span>
                <div className="min-w-0 md:mt-3">
                  <p className="text-body-strong text-ink">{s.label}</p>
                  <p className="text-caption text-steel">{s.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </figure>
    </Section>
  );
}
