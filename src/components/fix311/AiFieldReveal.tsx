import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { DEMO_POINT } from "@/lib/config";
import type { AiField } from "@/lib/demo-content";
import { AiChip } from "./AiChip";

/** Small Voyager raster tile centered near the report, for the Location row. */
function tileFor(lat: number, lng: number, z = 16) {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return `https://basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}@2x.png`;
}

function UrgencyPill({ value }: { value: string }) {
  const high = value === "High";
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-chip px-2.5 text-body-strong",
        high ? "bg-red-tint text-ink" : value === "Medium" ? "bg-muted text-ink" : "bg-muted text-steel",
      )}
    >
      <span aria-hidden="true" className={cn("size-2 rounded-full", high ? "bg-flag-red" : "bg-steel")} />
      {value}
    </span>
  );
}

function FieldRow({
  field,
  edited,
  onChange,
}: {
  field: AiField;
  edited: boolean;
  onChange: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(field.value);
  const reasonId = useId();

  return (
    <div className={cn("rounded-tile px-3 py-2.5 transition-colors", edited ? "bg-transparent" : "bg-sky")}>
      <div className="flex items-start gap-3">
        {field.kind === "location" ? (
          <span className="relative mt-0.5 size-11 shrink-0 overflow-hidden rounded-input bg-muted">
            <img src={tileFor(DEMO_POINT.lat, DEMO_POINT.lng)} alt="" className="size-full object-cover" />
            <span aria-hidden="true" className="absolute top-1/2 left-1/2 size-2.5 -translate-1/2 rounded-full bg-lake ring-2 ring-white" />
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => setEditing((e) => !e)}
          className="min-w-0 flex-1 rounded-input text-left"
          aria-expanded={editing}
          aria-label={`${field.label}: ${field.value}. Change`}
          // The visible reason ("Dark depression, broken edges") is read after the name.
          aria-describedby={field.reason && !edited ? reasonId : undefined}
        >
          <span className="block text-caption text-steel">{field.label}</span>
          <span className="mt-0.5 block">
            {field.kind === "urgency" ? <UrgencyPill value={field.value} /> : <span className="text-body-strong text-ink">{field.value}</span>}
          </span>
          {field.reason && !edited ? <span id={reasonId} className="mt-0.5 block text-caption text-steel">{field.reason}</span> : null}
        </button>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <AiChip edited={edited} />
          {field.kind === "location" ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="-my-2 -mr-2 inline-flex min-h-11 items-center rounded-chip px-2 text-caption font-semibold text-lake hover:bg-sky"
            >
              Change
            </button>
          ) : null}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {editing ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            {field.options ? (
              <div className="flex flex-wrap gap-2 pt-2.5" role="radiogroup" aria-label={field.label}>
                {field.options.map((o) => (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={o === field.value}
                    onClick={() => {
                      onChange(o);
                      setEditing(false);
                    }}
                    className={cn(
                      "h-9 rounded-chip px-3.5 text-body-strong",
                      o === field.value ? "bg-ink text-white" : "bg-white text-ink ring-1 ring-hairline ring-inset",
                    )}
                  >
                    {o}
                  </button>
                ))}
              </div>
            ) : (
              <form
                className="flex gap-2 pt-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  onChange(draft.trim() || field.value);
                  setEditing(false);
                }}
              >
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label={field.label}
                  className="h-10 min-w-0 flex-1 rounded-input border border-hairline bg-white px-3 text-body"
                />
                <button type="submit" className="inline-flex h-10 items-center gap-1 rounded-input bg-ink px-3 text-body-strong text-white">
                  <Check className="size-4" aria-hidden="true" />
                  Save
                </button>
              </form>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/**
 * The AI moment (DESIGN §6a). Rows resolve one at a time, 250 ms apart, after analysis returns.
 * Every row is tappable to edit; edited rows lose the sky tint and their chip reads "Edited".
 */
export function AiFieldReveal({ fields, ready, className }: { fields: AiField[]; ready: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const [values, setValues] = useState<Record<string, string>>({});
  const stagger = reduce ? 0 : 0.25;

  return (
    <div className={cn("flex flex-col gap-1.5", className)} aria-live="polite" aria-busy={!ready}>
      {fields.map((f, i) =>
        ready ? (
          <motion.div
            key={f.key}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * stagger, duration: 0.32, ease: "easeOut" }}
          >
            <FieldRow
              field={{ ...f, value: values[f.key] ?? f.value }}
              edited={values[f.key] !== undefined && values[f.key] !== f.value}
              onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))}
            />
          </motion.div>
        ) : (
          <div key={f.key} className="rounded-tile bg-muted/70 px-3 py-2.5">
            <span className="block text-caption text-steel">{f.label}</span>
            <span className="mt-1.5 block h-4 w-2/5 animate-pulse rounded-chip bg-hairline" />
          </div>
        ),
      )}
    </div>
  );
}
