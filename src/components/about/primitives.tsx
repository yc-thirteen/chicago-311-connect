import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import type { Figure, MaybeSource, Point, Tag } from "@/content/about";
import { AiChip } from "@/components/fix311/AiChip";
import { ICONS } from "./icons";

/** Same column as SiteNav: max 1120 px, 16 / 24 px gutters. */
export const COLUMN = "mx-auto w-full max-w-[1120px] px-4 sm:px-6";

/**
 * One About section: a short heading, an optional one-line dek, then the visual.
 * Anchored by id for in-page links; scroll margin clears the sticky 56 px SiteNav.
 */
export function Section({
  id,
  title,
  dek,
  aside,
  children,
  className,
}: {
  id: string;
  title: string;
  dek?: string | undefined;
  /** Small right-side meta on wide screens (e.g. "As of Nov 2026"). */
  aside?: ReactNode;
  children: ReactNode;
  className?: string | undefined;
}) {
  const headingId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn("scroll-mt-20 border-t border-hairline py-14 sm:py-20", className)}
    >
      <div className={COLUMN}>
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="max-w-[60ch]">
            <h2
              id={headingId}
              className="text-title-1 text-ink text-balance sm:text-[36px] sm:leading-[40px] sm:tracking-[-0.025em]"
            >
              {title}
            </h2>
            {dek ? <p className="mt-2 text-body text-steel text-pretty">{dek}</p> : null}
          </div>
          {aside ? <div className="text-caption text-steel">{aside}</div> : null}
        </header>
        <div className="mt-8 sm:mt-10">{children}</div>
      </div>
    </section>
  );
}

/** A source link: opens in a new tab, 44 px tall hit area without looking bigger. */
export function SourceLink({
  source,
  className,
}: {
  source: MaybeSource;
  className?: string | undefined;
}) {
  if (!source.url) {
    return <span className={cn("text-caption text-steel", className)}>{source.label}</span>;
  }
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "relative inline rounded-sm text-caption font-semibold text-lake underline decoration-lake/30 underline-offset-2 hover:decoration-lake",
        // Invisible 44 px hit area.
        "before:absolute before:-inset-x-1 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']",
        className,
      )}
    >
      {source.label}
      <ArrowUpRight className="ml-0.5 inline-block size-3.5 align-[-2px]" aria-hidden="true" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** Honesty tag for content tags. HonestyTag covers three kinds; "Unverified" is styled to match. */
export function ContentTag({
  tag,
  className,
}: {
  tag: Tag | undefined;
  className?: string | undefined;
}) {
  if (!tag || tag === "Source") return null;
  const cls = className ? { className } : {};
  if (tag === "Assumption") return <HonestyTag kind="assumption" {...cls} />;
  if (tag === "Simulated") return <HonestyTag kind="simulated" {...cls} />;
  if (tag === "City of Chicago data") return <HonestyTag kind="city-data" {...cls} />;
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-chip bg-muted px-1.5 text-[11px] leading-none font-semibold text-[#46546A]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="size-1.5 rounded-full border border-dashed border-[#46546A]"
      />
      Unverified
    </span>
  );
}

/** Initials for an avatar. "[Name]" placeholders give an empty string. */
export function initialsOf(name: string) {
  const clean = name
    .replace(/\[.*?\]/g, "")
    .replace(/\./g, "")
    .trim();
  return clean
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/**
 * One short point: a lucide icon in a soft tile, a bold title, ≤ 2 lines of body, then optional
 * "Why AI" line, fine print and sources. `tone` picks the tile tint (blue = the City, marigold =
 * neighbors, per DESIGN §2).
 */
export function PointItem({
  point,
  tone = "city",
  headingLevel = 3,
  className,
}: {
  point: Point;
  tone?: "city" | "community" | "neutral" | undefined;
  headingLevel?: 3 | 4 | undefined;
  className?: string | undefined;
}) {
  const Icon = ICONS[point.icon];
  const H = headingLevel === 3 ? "h3" : "h4";
  return (
    <div className={cn("flex min-w-0 gap-3.5", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-tile",
          tone === "community" && "bg-marigold-tint text-marigold-ink",
          tone === "city" && "bg-sky text-lake",
          tone === "neutral" && "bg-muted text-ink",
        )}
      >
        <Icon className="size-5" strokeWidth={2} />
      </span>
      <div className="min-w-0">
        <H className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-strong text-ink">
          {point.title}
          {point.ai ? <AiChip /> : null}
        </H>
        <p className="mt-0.5 text-body text-steel text-pretty">{point.body}</p>
        {point.why ? (
          <p className="mt-1.5 text-caption text-ink text-pretty">
            <span className="font-semibold text-lake">Why AI: </span>
            {point.why}
          </p>
        ) : null}
        {point.note ? <p className="mt-1 text-caption text-steel">{point.note}</p> : null}
        {point.sources?.length ? (
          <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-2">
            {point.sources.map((s) => (
              <SourceLink key={s.url} source={s} />
            ))}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * A big figure with its label, fine print, honesty tag and source links. Ruled on top in ink, so
 * a row of them reads as a ledger, not a row of cards. `extra` renders last (e.g. the "How we
 * got this" math popover).
 */
export function FigureTile({
  figure,
  extra,
  className,
}: {
  figure: Figure;
  extra?: ReactNode;
  className?: string | undefined;
}) {
  const links = [...(figure.source ? [figure.source] : []), ...(figure.sources ?? [])];
  return (
    <div className={cn("min-w-0 border-t-2 border-ink pt-4", className)}>
      <p className="text-data-xl text-ink">{figure.value}</p>
      <p className="mt-1.5 max-w-[30ch] text-body-strong text-ink text-pretty">{figure.label}</p>
      {figure.note ? <p className="mt-1 max-w-[40ch] text-caption text-steel text-pretty">{figure.note}</p> : null}
      {figure.tag || links.length ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <ContentTag tag={figure.tag} />
          {links.map((s) => (
            <SourceLink key={s.url} source={s} />
          ))}
        </div>
      ) : null}
      {extra ? <div className="mt-2">{extra}</div> : null}
    </div>
  );
}
