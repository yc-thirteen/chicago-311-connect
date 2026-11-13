/** Force US formatting everywhere: "$964K", "$1.50M", "1,284" regardless of browser language. */
export const LOCALE = "en-US";

/** $1.50M / $412K / $2.1K: compact money for figures and bar labels. */
export function money(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `$${Math.round(n / 1_000)}K`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n}`;
}
