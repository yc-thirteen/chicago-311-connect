import { useEffect, useId, useState } from "react";
import { Check, Copy, Pencil, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AiChip } from "@/components/fix311/AiChip";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { demoSummary, summaryText, type CityReportSummary } from "@/lib/ai/city-report";
import type { CityReportAiInput } from "@/lib/city-report";
import { cityReportSummary } from "@/server-fns/city-report.functions";
import { cn } from "@/lib/utils";
import { readSummary, writeSummary, type SavedSummary } from "./summary-store";

const BTN =
  "inline-flex h-11 items-center gap-1.5 rounded-button px-3 text-body-strong transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const BTN_SECONDARY = cn(BTN, "bg-white text-ink ring-1 ring-hairline ring-inset hover:bg-muted");

/**
 * The yearly summary. Claude writes it once per year on a click ("Write with Claude"), from the
 * computed aggregates only; it's saved (city_reports table, else this device) and reused. Until
 * then a demo summary built from the same numbers is shown, tagged Simulated.
 */
export function AiSummary({ year, input, hash, className }: { year: number; input: CityReportAiInput; hash: string; className?: string | undefined }) {
  const [saved, setSaved] = useState<SavedSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<CityReportSummary | null>(null);
  const uid = useId();

  // Load the saved summary for this year: device copy first, then the shared table.
  useEffect(() => {
    let live = true;
    setEditing(false);
    const local = readSummary(year);
    setSaved(local);
    cityReportSummary({ data: { mode: "read", year, hash, input: null } })
      .then((res) => {
        if (!live || res.source !== "saved" || !res.summary || !res.hash) return;
        const next: SavedSummary = {
          hash: res.hash,
          summary: res.summary,
          model: res.model,
          generatedAt: res.generatedAt,
          edited: local && local.hash === res.hash ? local.edited : null,
        };
        writeSummary(year, next);
        setSaved(next);
      })
      .catch(() => {
        // Offline or the server function is unavailable: the device copy (or demo) stays.
      });
    return () => {
      live = false;
    };
    // hash changes don't refetch: the saved row is per year.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const isAi = !!saved;
  const stale = !!saved && saved.hash !== hash;
  const edited = !!saved?.edited;
  const current: CityReportSummary = saved ? (saved.edited ?? saved.summary) : demoSummary(input);

  async function generate() {
    setBusy(true);
    try {
      const res = await cityReportSummary({ data: { mode: "generate", year, hash, input } });
      if ((res.source === "ai" || res.source === "saved") && res.summary && res.hash) {
        const next: SavedSummary = { hash: res.hash, summary: res.summary, model: res.model, generatedAt: res.generatedAt, edited: null };
        writeSummary(year, next);
        setSaved(next);
        toast.success(res.source === "ai" ? `Claude wrote the ${year} summary` : `Loaded the saved ${year} summary`);
      } else {
        toast.error("Claude couldn't write the summary right now. The demo summary stays.");
      }
    } catch {
      toast.error("Couldn't reach Claude. The demo summary stays.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    const text = summaryText(year, current) + (isAi ? `\n\nWritten by Claude${edited ? ", edited by City staff" : ""}.` : "\n\n(Simulated demo summary)");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Summary copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it.");
    }
  }

  function startEdit() {
    setDraft({ overview: current.overview, recommendations: [...current.recommendations] });
    setEditing(true);
  }

  function saveEdit() {
    if (!saved || !draft) return;
    const clean = { overview: draft.overview.trim(), recommendations: draft.recommendations.map((r) => r.trim()) };
    const next = { ...saved, edited: clean };
    writeSummary(year, next);
    setSaved(next);
    setEditing(false);
    toast.success("Edits saved on this device");
  }

  const date = saved?.generatedAt
    ? new Date(saved.generatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : null;

  return (
    <section aria-labelledby={`${uid}-h`} className={cn("flex flex-col rounded-card bg-white p-4 ring-1 ring-hairline print:break-inside-avoid", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`${uid}-h`} className="text-title-2 text-ink">
          Summary
        </h2>
        {isAi ? (
          <>
            <span className="inline-flex h-6 items-center gap-1 rounded-chip bg-sky px-2 text-caption font-semibold text-ink">
              <ChicagoStar className="size-3 text-lake" />
              Written by Claude
            </span>
            <AiChip edited={edited} />
          </>
        ) : (
          <>
            <HonestyTag kind="simulated" />
            <span className="text-caption text-steel">Demo summary from these numbers</span>
          </>
        )}
      </div>

      {editing && draft ? (
        <div className="mt-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-caption text-steel">Overview</span>
            <textarea
              value={draft.overview}
              onChange={(e) => setDraft({ ...draft, overview: e.target.value })}
              rows={5}
              className="rounded-input bg-white px-3 py-2 text-body text-ink ring-1 ring-hairline ring-inset"
            />
          </label>
          {draft.recommendations.map((r, i) => (
            <label key={i} className="flex flex-col gap-1">
              <span className="text-caption text-steel">Recommendation {i + 1}</span>
              <input
                value={r}
                onChange={(e) =>
                  setDraft({ ...draft, recommendations: draft.recommendations.map((x, j) => (j === i ? e.target.value : x)) })
                }
                className="h-11 rounded-input bg-white px-3 text-body text-ink ring-1 ring-hairline ring-inset"
              />
            </label>
          ))}
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-3" aria-live="polite">
          <p className="max-w-[80ch] text-body text-ink">{current.overview}</p>
          <div>
            <h3 className="text-body-strong text-ink">Recommendations for {year + 1}</h3>
            <ol className="mt-1.5 flex flex-col gap-1.5">
              {current.recommendations.map((r, i) => (
                <li key={i} className="flex gap-2 text-body text-ink">
                  <span aria-hidden="true" className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-sky text-caption font-semibold text-lake">
                    {i + 1}
                  </span>
                  <span className="max-w-[80ch]">{r}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {isAi ? (
        <p className="mt-3 text-caption text-steel">
          {stale ? "The numbers changed since Claude wrote this. " : null}
          Claude saw only the totals on this page{date ? `, on ${date}` : ""}.
        </p>
      ) : null}

      <div data-print-hide className="mt-auto flex flex-wrap items-center gap-2 pt-4 print:hidden">
        {editing ? (
          <>
            <button type="button" onClick={saveEdit} className={cn(BTN, "bg-lake text-white hover:bg-lake-deep")}>
              <Check className="size-4" aria-hidden="true" />
              Save edits
            </button>
            <button type="button" onClick={() => setEditing(false)} className={BTN_SECONDARY}>
              Cancel
            </button>
          </>
        ) : (
          <>
            {!isAi || stale ? (
              <button
                type="button"
                onClick={generate}
                disabled={busy}
                aria-busy={busy}
                className={cn(BTN, "bg-lake text-white hover:bg-lake-deep")}
              >
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ChicagoStar className="size-4" />}
                {busy ? "Writing, up to 30 seconds…" : stale ? "Rewrite with Claude" : "Write with Claude"}
              </button>
            ) : null}
            <button type="button" onClick={copy} className={BTN_SECONDARY}>
              <Copy className="size-4" aria-hidden="true" />
              Copy
            </button>
            {isAi ? (
              <button type="button" onClick={startEdit} className={BTN_SECONDARY}>
                <Pencil className="size-4" aria-hidden="true" />
                Edit
              </button>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
