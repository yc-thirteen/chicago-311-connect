import type { AiTouchpoint } from "@/content/about";
import { AiChip } from "@/components/fix311/AiChip";
import { Section } from "./primitives";

/** "AI calls per report: at most 3" → { label: "AI calls per report", value: "at most 3" }. */
/**
 * "AI calls per new report: 2 (photo read + safety check). A +1: 0."
 *   → { label: "AI calls per new report", value: "2", rest: "Photo read + safety check. A +1: 0." }
 * Only the leading figure goes big; whatever follows is a caption.
 */
function splitFigure(text: string) {
  const m = /^(.*?):\s*(.+)$/.exec(text);
  const label = m ? m[1]! : "";
  const tail = m ? m[2]! : text;
  const n = /^((?:at most\s+|up to\s+)?[\d.,]+)\s*(.*)$/i.exec(tail);
  if (!n) return { label, value: tail, rest: "" };
  let rest = n[2]!.replace(/^\((.*?)\)\.?\s*/, "$1. ").trim();
  rest = rest.charAt(0).toUpperCase() + rest.slice(1);
  return { label, value: n[1]!, rest };
}

/**
 * Where the AI helps, when it runs and which model. The budget of calls and the ranking rule
 * are the two big statements; the table is the evidence.
 */
export function AiSection({
  touchpoints,
  perReport,
  perReportNote,
  principle,
}: {
  touchpoints: AiTouchpoint[];
  perReport: string;
  perReportNote?: string | undefined;
  principle: string;
}) {
  const fig = splitFigure(perReport);
  return (
    <Section
      id="ai"
      title="Where AI helps"
      dek="It reads the photo and fills the form. People decide the rest."
    >
      <div className="grid gap-10 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-14">
        <div className="flex flex-col gap-8">
          <div>
            {fig.label ? <p className="text-body-strong text-ink">{fig.label}</p> : null}
            <p className="mt-1 text-data-xl text-ink">{fig.value}</p>
            {fig.rest ? (
              <p className="mt-1.5 max-w-[32ch] text-body text-steel text-pretty">{fig.rest}</p>
            ) : null}
            {perReportNote ? (
              <p className="mt-1.5 max-w-[36ch] text-caption text-steel text-pretty">
                {perReportNote}
              </p>
            ) : null}
          </div>
          <p className="border-l-4 border-flag-blue pl-4 text-title-2 text-ink text-pretty">
            {principle}
          </p>
        </div>

        {touchpoints.length ? (
          <div className="min-w-0">
            {/* Wide screens: a real table. */}
            <table className="hidden w-full border-collapse text-left sm:table">
              <caption className="sr-only">
                AI touchpoints: what each does, when it runs, and the model
              </caption>
              <thead>
                <tr className="border-b border-ink/80 text-caption text-steel">
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    AI step
                  </th>
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    What it does
                  </th>
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    When it runs
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    Model
                  </th>
                </tr>
              </thead>
              <tbody>
                {touchpoints.map((t) => (
                  <tr key={t.name} className="border-b border-hairline align-top">
                    <th scope="row" className="py-3.5 pr-4 text-left font-normal">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-body-strong text-ink">{t.name}</span>
                        <AiChip />
                      </span>
                    </th>
                    <td className="py-3.5 pr-4 text-body text-ink">
                      {t.what}
                      {t.note ? (
                        <span className="mt-0.5 block text-caption text-steel">{t.note}</span>
                      ) : null}
                    </td>
                    <td className="py-3.5 pr-4 text-body text-ink">{t.when}</td>
                    <td className="py-3.5 text-caption text-steel">{t.model}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Phones: the same rows, stacked. */}
            <ul className="divide-y divide-hairline border-y border-hairline sm:hidden">
              {touchpoints.map((t) => (
                <li key={t.name} className="py-4">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-body-strong text-ink">{t.name}</span>
                    <AiChip />
                  </p>
                  <p className="mt-1 text-body text-ink">{t.what}</p>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption">
                    <dt className="text-steel">When</dt>
                    <dd className="text-ink">{t.when}</dd>
                    <dt className="text-steel">Model</dt>
                    <dd className="text-ink">{t.model}</dd>
                    {t.note ? (
                      <>
                        <dt className="text-steel">Note</dt>
                        <dd className="text-ink">{t.note}</dd>
                      </>
                    ) : null}
                  </dl>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-body text-steel">The list of AI steps is on its way.</p>
        )}
      </div>
    </Section>
  );
}
