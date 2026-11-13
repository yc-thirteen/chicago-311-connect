import type { Feature } from "@/content/about";
import { Section } from "./primitives";
import { Screenshot, aspectOf } from "./Screenshot";

/**
 * Real screens, short captions. The two platforms keep their own frames: resident features
 * as phone screens in one row, Government Console features in the next. Console shots are tight
 * 440×640 panel crops shown at 75–100% of their real size, so their text stays readable; tiles
 * cap at 440 px (the panel's real width) and only go three-up where each is ≥ ~340 px wide.
 */
export function Features({ features }: { features: Feature[] }) {
  // The explicit `aspect` in about.ts wins; aspectOf only guesses from the path when it's missing.
  const items = features.map((f) => ({ ...f, aspect: aspectOf(f) }));
  const phone = items.filter((f) => f.aspect === "phone");
  const desktop = items.filter((f) => f.aspect !== "phone");
  return (
    <Section
      id="features"
      title="What it does"
      dek="Residents use it on their phone. City staff use it at their desk."
    >
      {items.length === 0 ? (
        <p className="text-body text-steel">Screens from the app will appear here.</p>
      ) : null}
      {phone.length ? (
        <div>
          <h3 className="text-body-strong text-ink">For residents</h3>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            {phone.map((f) => (
              <li key={f.caption + f.screenshot} className="min-w-0">
                <Screenshot
                  src={f.screenshot}
                  alt={f.alt}
                  aspect="phone"
                  className="max-w-[240px]"
                />
                <p className="mt-3 max-w-[240px] text-body-strong text-ink text-pretty">
                  {f.caption}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {desktop.length ? (
        <div className={phone.length ? "mt-14" : undefined}>
          <h3 className="text-body-strong text-ink">For City government</h3>
          <ul className="mt-4 grid gap-x-6 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
            {desktop.map((f) => (
              <li key={f.caption + f.screenshot} className="mx-auto w-full max-w-[440px] min-w-0">
                <Screenshot src={f.screenshot} alt={f.alt} aspect={f.aspect} />
                <p className="mt-3 text-body-strong text-ink text-pretty">{f.caption}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Section>
  );
}
