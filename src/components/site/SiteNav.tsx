import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";

/**
 * The website's top nav: About / Residents / Government (orchestrator-owned).
 * Shown on About, around the desktop phone frame and on the Government sign-in page. The resident app
 * on a phone and the signed-in console use their own headers instead.
 */
const LINKS = [
  { to: "/", label: "About", exact: true },
  { to: "/resident", label: "Residents", exact: false },
  { to: "/city", label: "Government", exact: false },
] as const;

export function SiteNav({ className }: { className?: string | undefined }) {
  return (
    <header className={cn("relative z-50 h-14 w-full shrink-0 bg-background/95 backdrop-blur-sm", className)}>
      <div className="mx-auto flex h-full max-w-[1120px] items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          to="/"
          className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-button px-2 text-[17px] font-bold tracking-[-0.01em] text-ink"
        >
          <ChicagoStar className="size-[18px] text-flag-red" />
          <span>
            <span className="block">Fix311</span>
            <span className="hidden text-[11px] leading-4 font-normal tracking-normal text-steel lg:block">One photo. One shared report. Real accountability.</span>
          </span>
        </Link>
        <nav aria-label="Site" className="flex items-stretch gap-0.5 self-stretch sm:gap-2">
          {LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              activeOptions={{ exact: l.exact }}
              className="flex min-w-11 items-center border-b-2 border-transparent px-1.5 text-[14px] font-semibold whitespace-nowrap text-steel hover:text-ink data-[status=active]:border-lake data-[status=active]:text-ink sm:px-2.5 sm:text-[15px]"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
