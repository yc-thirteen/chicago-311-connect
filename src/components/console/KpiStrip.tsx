import NumberFlow, { type Format } from "@number-flow/react";
import { cn } from "@/lib/utils";
import { URGENT_SCORE } from "@/lib/priority";
import { HonestyTag } from "@/components/fix311/HonestyTag";

const USD: Format = {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
};

/**
 * ONE compact KPI strip with hairline dividers (not a row of cards): open reports, urgent projects,
 * selected projects, predicted total cost, predicted crew-days, schedule status.
 */
export function KpiStrip({
  openReports,
  urgent,
  selected,
  cost,
  crewDays,
  status,
  className,
}: {
  openReports: number;
  urgent: number;
  selected: number;
  cost: number;
  crewDays: number;
  status: "empty" | "draft" | "published";
  className?: string | undefined;
}) {
  const items: { label: string; value: number; format?: Format; tone?: string | undefined }[] = [
    { label: "Open reports", value: openReports },
    {
      label: `Urgent (${URGENT_SCORE}+)`,
      value: urgent,
      tone: urgent > 0 ? "text-flag-red" : undefined,
    },
    { label: "Selected projects", value: selected },
    { label: "Predicted total cost", value: cost, format: USD },
    { label: "Predicted crew-days", value: crewDays },
  ];
  return (
    <div className={cn("flex flex-wrap items-stretch", className)}>
      <dl
        className="flex flex-wrap items-stretch divide-x divide-hairline"
        aria-label="Key figures"
      >
        {items.map((k) => (
          <div
            key={k.label}
            className="flex min-w-0 flex-col justify-center px-3 py-0.5 first:pl-0"
          >
            <dt className="text-[11px] leading-4 whitespace-nowrap text-steel">{k.label}</dt>
            <dd className={cn("text-title-2 leading-6 text-ink tabular-nums", k.tone)}>
              <NumberFlow
                value={k.value}
                locales="en-US"
                {...(k.format ? { format: k.format } : {})}
              />
            </dd>
          </div>
        ))}
        <div className="flex min-w-0 flex-col justify-center px-3 py-0.5">
          <dt className="flex items-center gap-1.5 text-[11px] leading-4 whitespace-nowrap text-steel">
            Schedule
          </dt>
          <dd className="flex items-center gap-1.5 text-title-2 leading-6 text-ink">
            <span
              aria-hidden="true"
              className={cn(
                "size-2 rounded-full",
                status === "published" ? "bg-lake" : "border border-steel",
              )}
            />
            {status === "published" ? "Published" : "Draft"}
          </dd>
        </div>
      </dl>
      <div className="flex items-center border-l border-hairline pl-3">
        <HonestyTag kind="simulated" />
      </div>
    </div>
  );
}
