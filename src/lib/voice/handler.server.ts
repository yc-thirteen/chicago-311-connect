/**
 * The voice-report pipeline, shared by the Siri Shortcut endpoint (/api/voice-report, token
 * required) and the in-app voice screen (server function, no token in the browser).
 *   text → classify (AI, 8 s, keyword fallback) → reverse geocode → IDOT routing
 *   → duplicate within 150 m → insert a report or a +1 → spoken line from a template.
 * Every row is is_demo = true (hackathon rule: nothing is filed with the real 311).
 */
import { VoiceInputSchema, type VoiceInput, type VoiceResponse } from "./input";
import { runDuplicateCheck } from "@/lib/ai/duplicate.server";
import { classifyVoice, type ClassifyOutcome } from "./classify.server";
import { reverseGeocode, type Place } from "./geocode.server";
import { VOICE_DEDUPE_RADIUS_M } from "./models";
import {
  DEPARTMENT,
  SR_TYPE,
  bboxAround,
  findDuplicate,
  inChicago,
  spokenLine,
  urgencyToSeverity,
  type DupCandidate,
} from "./rules";

export { VoiceInputSchema, type VoiceInput, type VoiceResponse };

type Row = DupCandidate & { demo_key: string | null; created_at: string; neighbors?: number | null };

/** Database access the pipeline needs; injectable so tests never touch the shared database. */
export type VoiceDb = {
  nearby(lat: number, lng: number, radiusM: number): Promise<Row[]>;
  countChildren(parentId: string, sinceIso: string): Promise<{ today: number; total: number }>;
  insert(row: Record<string, unknown>): Promise<{ id: string } | null>;
};

export type VoiceDeps = {
  classify: (text: string) => Promise<ClassifyOutcome>;
  geocode: (lat: number, lng: number) => Promise<Place>;
  db: VoiceDb;
  now?: () => Date;
  sameProblem?: (input: Parameters<typeof runDuplicateCheck>[0]) => ReturnType<typeof runDuplicateCheck>;
};

/** Start of "today" in Chicago, as an ISO timestamp. */
export function startOfChicagoDay(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const secondsIntoDay = (get("hour") % 24) * 3600 + get("minute") * 60 + get("second");
  return new Date(now.getTime() - secondsIntoDay * 1000 - now.getMilliseconds()).toISOString();
}

export async function handleVoiceReport(input: VoiceInput, source: "shortcut" | "voice", deps: VoiceDeps): Promise<VoiceResponse> {
  const now = deps.now?.() ?? new Date();
  // AI classification and the street lookup run in parallel to stay inside the Shortcut's patience.
  const [cls, place] = await Promise.all([deps.classify(input.text), deps.geocode(input.lat, input.lng)]);
  const routedToState = !!place.expressway;
  const department = routedToState ? "IDOT" : DEPARTMENT[cls.category];

  let dup = inChicago(input.lat, input.lng)
    ? findDuplicate(
        await deps.db.nearby(input.lat, input.lng, VOICE_DEDUPE_RADIUS_M),
        { lat: input.lat, lng: input.lng, category: cls.category },
        VOICE_DEDUPE_RADIUS_M,
      )
    : null;

  if (dup && deps.sameProblem) {
    const decision = await deps.sameProblem({ category: cls.category, description: cls.crew_note,
      candidate: { id: dup.report.demo_key ?? dup.report.id, category: dup.report.category, description: dup.report.category },
      distance_m: dup.distanceM, radius_m: VOICE_DEDUPE_RADIUS_M });
    if (decision.probability < 0.5) dup = null;
  }

  const aiJson = { source: cls.source, urgency: cls.urgency, text: input.text, routed_to_state: routedToState };
  const common = {
    category: cls.category,
    lat: input.lat,
    lng: input.lng,
    source,
    is_demo: true,
    city_id: "chicago",
  };

  if (dup) {
    const parent = dup.report;
    const counts = await deps.db.countChildren(parent.id, startOfChicagoDay(now));
    const parentToday = Date.parse(parent.created_at) >= Date.parse(startOfChicagoDay(now)) ? 1 : 0;
    const row = await deps.db.insert({ ...common, parent_id: parent.id, status: parent.status, ai_json: aiJson });
    if (!row) throw new Error("Could not save the +1");
    return {
      spoken: spokenLine({
        category: cls.category,
        street: place.street,
        expressway: place.expressway,
        // Seeded reports keep their neighbor count in `neighbors`; app rows count their +1 children.
        duplicate: { othersToday: counts.today + parentToday, othersTotal: Math.max(parent.neighbors ?? 0, 1) + counts.total },
      }),
      report_id: parent.id,
      app_id: parent.demo_key ?? parent.id,
      action: "plus_one",
      category: cls.category,
      urgency: cls.urgency,
      department,
      routed_to_state: routedToState,
      street: place.street,
      classified_by: cls.source,
    };
  }

  const row = await deps.db.insert({
    ...common,
    status: "reported",
    title: cls.title,
    crew_note: cls.crew_note,
    department,
    sr_type: routedToState ? null : (SR_TYPE[cls.category] ?? null),
    severity: urgencyToSeverity(cls.urgency),
    ai_confidence: cls.source === "ai" ? cls.urgency : null,
    ai_json: aiJson,
    address: place.address ? (routedToState ? place.address : `Near ${place.address}`) : null,
  });
  if (!row) throw new Error("Could not save the report");
  // TODO(safety score): call Agent AI's safety-score server fn for this new report (not for a +1).
  return {
    spoken: spokenLine({ category: cls.category, street: place.street, expressway: place.expressway, duplicate: null }),
    report_id: row.id,
    app_id: row.id,
    action: "created",
    category: cls.category,
    urgency: cls.urgency,
    department,
    routed_to_state: routedToState,
    street: place.street,
    classified_by: cls.source,
  };
}

/** Production dependencies: AI gateway, Nominatim, and the service-role Supabase client. */
export async function defaultVoiceDeps(): Promise<VoiceDeps> {
  // Service role when the server has it (Lovable Cloud); otherwise the public client, which the
  // database's insert policy allows for demo reports and +1s inside the Chicago box.
  const db = process.env["SUPABASE_SERVICE_ROLE_KEY"]
    ? (await import("@/integrations/supabase/client.server")).supabaseAdmin
    : (await import("@/integrations/supabase/client")).supabase;
  type Q = {
    select(cols: string, opts?: Record<string, unknown>): Q;
    gte(c: string, v: unknown): Q;
    lte(c: string, v: unknown): Q;
    eq(c: string, v: unknown): Q;
    neq(c: string, v: unknown): Q;
    is(c: string, v: null): Q;
    limit(n: number): Q;
    single(): Q;
    insert(row: Record<string, unknown>): Q;
    then<R>(f: (r: { data: unknown; error: { message: string } | null; count?: number | null }) => R): Promise<R>;
  };
  const reports = () => db.from("reports" as never) as unknown as Q;
  return {
    classify: (text) => classifyVoice(text),
    sameProblem: runDuplicateCheck,
    geocode: (lat, lng) => reverseGeocode(lat, lng),
    db: {
      async nearby(lat, lng, radiusM) {
        const b = bboxAround(lat, lng, radiusM);
        const { data, error } = await reports()
          .select("id,category,status,lat,lng,parent_id,demo_key,created_at,neighbors")
          .gte("lat", b.minLat)
          .lte("lat", b.maxLat)
          .gte("lng", b.minLng)
          .lte("lng", b.maxLng)
          .is("parent_id", null)
          .limit(50);
        if (error) throw new Error(error.message);
        return (data ?? []) as Row[];
      },
      async countChildren(parentId, sinceIso) {
        const all = await reports().select("id", { count: "exact", head: true }).eq("parent_id", parentId);
        const today = await reports().select("id", { count: "exact", head: true }).eq("parent_id", parentId).gte("created_at", sinceIso);
        return { today: today.count ?? 0, total: all.count ?? 0 };
      },
      async insert(row) {
        const { data, error } = await reports().insert(row).select("id").single();
        if (error) throw new Error(error.message);
        return data as { id: string };
      },
    },
  };
}
