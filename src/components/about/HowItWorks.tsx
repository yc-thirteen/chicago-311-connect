import type { Step } from "@/content/about";
import { Section } from "./primitives";
import { Screenshot, aspectOf } from "./Screenshot";

/**
 * A real sequence, so step numbers are allowed (DESIGN §7). Numbers sit on one line that
 * connects the steps on wide screens; screenshots are the resident app itself.
 */
export function HowItWorks({ steps }: { steps: Step[] }) {
  return (
    <Section
      id="how"
      title="How it works"
      dek="One photo in. Neighbors join. The City plans the fix. Neighbors confirm it."
    >
      {steps.length ? (
        <ol className="relative grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="relative min-w-0">
              {/* Connector to the next step's number (wide screens, where steps share a row). */}
              {i < steps.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="absolute top-[17px] right-[-12px] left-12 hidden h-0.5 bg-hairline lg:block"
                />
              ) : null}
              <span className="relative inline-flex size-9 items-center justify-center rounded-full bg-ink text-data text-white ring-4 ring-background">
                {i + 1}
              </span>
              <h3 className="mt-3 text-title-2 text-ink">{s.title}</h3>
              <p className="mt-1 text-caption text-steel sm:min-h-12 sm:text-body">{s.caption}</p>
              <Screenshot
                src={s.screenshot}
                alt={s.alt}
                aspect={aspectOf(s)}
                className="mt-4 max-w-[260px]"
              />
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-body text-steel">Screens from the app will appear here.</p>
      )}
    </Section>
  );
}
