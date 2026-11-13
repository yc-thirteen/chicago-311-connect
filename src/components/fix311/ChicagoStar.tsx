import { cn } from "@/lib/utils";

/** The six-pointed star from the Chicago flag. Used as the brand mark and inside AiChip. */
export function ChicagoStar({ className, title }: { className?: string; title?: string }) {
  // Six points: outer radius 10, inner radius 4.2, centered at 12,12.
  const pts = Array.from({ length: 12 }, (_, i) => {
    const r = i % 2 === 0 ? 10 : 4.2;
    const a = (Math.PI / 6) * i - Math.PI / 2;
    return `${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 24 24" className={cn("size-4 shrink-0", className)} aria-hidden={title ? undefined : true} role={title ? "img" : undefined}>
      {title ? <title>{title}</title> : null}
      <polygon points={pts} fill="currentColor" />
    </svg>
  );
}
