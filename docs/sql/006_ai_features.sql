-- =============================================================================
-- 006_ai_features.sql — ward console AI features (SPEC §7.3b, §7.8, §4.4)
--
-- HOW TO APPLY: in Lovable chat: "Apply docs/sql/006_ai_features.sql as a database migration,
-- exactly as written." Requires 001–005 and Lovable's lockdown migration (0004). There is no seed
-- section to run separately: the AI fills the new columns itself (see "AFTER APPLYING" at the end).
--
-- WHAT IT ADDS
--   reports        safety_score (0–1), safety_reason, safety_model, safety_scored_at
--                  → safety-score: "Is this a safety risk to people?", the danger input of the
--                    priority formula. Written only by the server (service role).
--   work_orders    ai_model, ai_treatment, ai_rationale, ai_alternative, ai_reports_hash, drafted_at
--                  → draft-work-order (Sonnet): treatment + quantities; prices computed in code.
--   verifications  ai_still_visible, ai_confidence, ai_label, ai_model, ai_checked_at
--                  → verify-photo (Haiku vision): is the original problem still visible?
--   views          verification_ai_summary (counts + latest AI label per report, no device ids)
--                  ai_calls_today (counts of AI calls today, America/Chicago) for the console footer
--                  report_priority (danger now uses safety_score; same columns + 2 appended)
--   policy         the public report insert policy now also rejects rows that set safety_* fields
--
-- Safe to re-run.
-- =============================================================================

-- 1. Columns ---------------------------------------------------------------------
alter table public.reports add column if not exists safety_score real;
alter table public.reports add column if not exists safety_reason text;
alter table public.reports add column if not exists safety_model text;
alter table public.reports add column if not exists safety_scored_at timestamptz;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reports_safety_score_range') then
    alter table public.reports
      add constraint reports_safety_score_range check (safety_score is null or (safety_score >= 0 and safety_score <= 1));
  end if;
end $$;

alter table public.work_orders add column if not exists ai_model text;
alter table public.work_orders add column if not exists ai_treatment text;
alter table public.work_orders add column if not exists ai_rationale jsonb;
alter table public.work_orders add column if not exists ai_alternative jsonb;
alter table public.work_orders add column if not exists ai_reports_hash text;
alter table public.work_orders add column if not exists drafted_at timestamptz;

alter table public.verifications add column if not exists ai_still_visible boolean;
alter table public.verifications add column if not exists ai_confidence real;
alter table public.verifications add column if not exists ai_label text;
alter table public.verifications add column if not exists ai_model text;
alter table public.verifications add column if not exists ai_checked_at timestamptz;

create index if not exists verifications_report_device_idx on public.verifications (report_id, device_id, created_at desc);
create index if not exists ai_calls_created_idx on public.ai_calls (created_at desc);

-- 2. Public report inserts may not set AI fields ------------------------------------
-- Same conditions as Lovable's "residents add demo reports" policy, plus the safety_* columns.
drop policy if exists "residents add demo reports" on public.reports;
create policy "residents add demo reports" on public.reports
  for insert to anon, authenticated
  with check (
    is_demo = true
    and city_id = 'chicago'
    and source in ('photo','voice','shortcut')
    and (status = 'reported' or parent_id is not null)
    and priority_brief is null and priority_brief_hash is null
    and city_sr_number is null
    and coalesce(plus_ones,0) = 0 and coalesce(neighbors,0) = 0
    and lat between 41.6 and 42.1 and lng between -87.95 and -87.5
    and length(category) <= 64
    and coalesce(length(title),0) <= 200
    and coalesce(length(address),0) <= 300
    and coalesce(length(crew_note),0) <= 1000
    and coalesce(length(photo_url),0) <= 2048
    and safety_score is null and safety_reason is null and safety_model is null and safety_scored_at is null
  );

-- 3. AI evidence on verifications, counts only (raw rows stay server-only, see 004) -------
create or replace view public.verification_ai_summary as
  select
    v.report_id,
    r.demo_key,
    count(*) filter (where v.ai_still_visible is true)::int as still_visible_count,
    count(*) filter (where v.ai_still_visible is false)::int as not_visible_count,
    count(*) filter (where v.ai_label is not null)::int as checked_count,
    (array_agg(v.ai_label order by v.created_at desc) filter (where v.ai_label is not null))[1] as latest_label
  from public.verifications v
  join public.reports r on r.id = v.report_id
  group by v.report_id, r.demo_key;
grant select on public.verification_ai_summary to anon, authenticated;

-- 4. AI calls today (America/Chicago), for the console footer ----------------------
create or replace view public.ai_calls_today as
  select
    count(*)::int as calls,
    count(*) filter (where fn = 'analyze-photo')::int as intake_calls,
    count(*) filter (where fn = 'priority-brief')::int as brief_calls,
    count(*) filter (where fn = 'draft-work-order')::int as draft_calls,
    count(*) filter (where fn = 'safety-score')::int as safety_calls,
    count(*) filter (where fn = 'verify-photo')::int as verify_calls,
    count(*) filter (where not ok)::int as failed_calls
  from public.ai_calls
  where created_at >= (date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago');
grant select on public.ai_calls_today to anon, authenticated;

-- 5. report_priority: danger = safety_score × hazard multiplier (severity until scored) -----
-- Same formula as src/lib/priority.ts. Output columns are unchanged; safety_score and
-- danger_source are appended. Runs as the view owner (004), returns aggregates only.
create or replace view public.report_priority with (security_invoker = false) as
with base as (
  select
    r.*,
    extract(epoch from (now() - r.created_at)) / 86400.0 as days_open,
    tct.median_days as typical_days,
    greatest(coalesce(r.neighbors, 0), 1 + coalesce(r.plus_ones, 0)) as neighbor_count,
    (select count(*) from public.petition_signatures ps join public.petitions p on p.id = ps.petition_id
      where p.report_id = r.id) as signatures,
    (select count(distinct v.device_id) from public.verifications v
      where v.report_id = r.id and v.verdict = 'still_broken') as still_broken,
    exists (select 1 from public.weather_alerts wa
      where wa.expires_at > now() and coalesce(wa.starts_at, now()) <= now()) as alert_active,
    (select max(case pl.kind when 'school' then 1.0 when 'park' then 0.8 else 0.7 end) from public.places pl
      where public.fix311_distance_m(r.lat, r.lng, pl.lat, pl.lng) <= 150) as place_weight,
    (select pl.label from public.places pl
      where public.fix311_distance_m(r.lat, r.lng, pl.lat, pl.lng) <= 150
      order by public.fix311_distance_m(r.lat, r.lng, pl.lat, pl.lng) limit 1) as near_place,
    coalesce(pw.danger, 30) as w_danger, coalesce(pw.trust, 20) as w_trust, coalesce(pw.overdue, 20) as w_overdue,
    coalesce(pw.place, 15) as w_place, coalesce(pw.community, 10) as w_community, coalesce(pw.hazard, 5) as w_hazard
  from public.reports r
  left join public.type_close_times tct on tct.sr_type = r.sr_type
  left join public.priority_weights pw on pw.ward = r.ward
  where r.status <> 'verified_fixed' and r.parent_id is null and r.kind is distinct from 'road_work'
),
comp as (
  select b.*,
    least(1.0, coalesce(b.safety_score::numeric, coalesce(b.severity, 0) / 5.0) *
      case b.hazard_to when 'pedestrians' then 1.3 when 'bikes' then 1.2 else 1.0 end) as c_danger,
    coalesce(b.place_weight, 0) as c_place,
    case when b.status = 'disputed' then 1.0 else 0.0 end as c_trust,
    case when b.typical_days > 0 then least(b.days_open / b.typical_days, 3.0) / 3.0 else 0.0 end as c_overdue,
    least(1.0, ln(1 + b.neighbor_count + b.signatures) / ln(21.0)) as c_community,
    case when b.category in ('ice','snow') and b.alert_active then 1.0 else 0.0 end as c_hazard,
    (greatest(b.w_danger,0) + greatest(b.w_trust,0) + greatest(b.w_overdue,0) + greatest(b.w_place,0)
      + greatest(b.w_community,0) + greatest(b.w_hazard,0)) as w_total
  from base b
),
pts as (
  select c.*,
    case when c.w_total > 0 then 100.0 / c.w_total else 0 end as k
  from comp c
),
scored as (
  select p.*,
    p.k * greatest(p.w_danger,0) * p.c_danger as p_danger,
    p.k * greatest(p.w_trust,0) * p.c_trust as p_trust,
    p.k * greatest(p.w_overdue,0) * p.c_overdue as p_overdue,
    p.k * greatest(p.w_place,0) * p.c_place as p_place,
    p.k * greatest(p.w_community,0) * p.c_community as p_community,
    p.k * greatest(p.w_hazard,0) * p.c_hazard as p_hazard,
    array_remove(array[
      case when coalesce(p.severity, 0) >= 5 and p.hazard_to = 'pedestrians' then 'Severity 5 with people walking at risk' end,
      case when p.status in ('city_complete','disputed') and p.still_broken >= 3
        then 'City said fixed, ' || public.fix311_n(p.still_broken) || ' neighbors say no' end,
      case when p.category in ('ice','snow') and p.on_arterial and p.alert_active then 'Ice on a main road during a weather alert' end,
      case when p.typical_days > 0 and p.days_open > 2 * p.typical_days then 'Open more than twice as long as usual' end
    ], null) as rules,
    case p.hazard_to when 'pedestrians' then ' to people walking' when 'bikes' then ' to bikes' when 'cars' then ' to cars' else '' end as who_to
  from pts p
)
select
  s.id as report_id,
  s.demo_key,
  s.ward,
  s.category,
  s.status,
  s.title,
  s.address,
  s.lat,
  s.lng,
  s.severity,
  s.hazard_to,
  s.sr_type,
  round(s.days_open::numeric, 2) as days_open,
  s.typical_days,
  s.neighbor_count as neighbors,
  s.signatures,
  s.still_broken,
  s.near_place,
  s.alert_active,
  jsonb_build_object('danger', s.c_danger, 'trust', s.c_trust, 'overdue', s.c_overdue,
    'place', s.c_place, 'community', s.c_community, 'hazard', s.c_hazard) as components,
  jsonb_build_object('danger', round(s.p_danger::numeric, 1), 'trust', round(s.p_trust::numeric, 1),
    'overdue', round(s.p_overdue::numeric, 1), 'place', round(s.p_place::numeric, 1),
    'community', round(s.p_community::numeric, 1), 'hazard', round(s.p_hazard::numeric, 1)) as points,
  round((s.p_danger + s.p_trust + s.p_overdue + s.p_place + s.p_community + s.p_hazard)::numeric)::int as score,
  cardinality(s.rules) > 0 as urgent,
  to_jsonb(s.rules) as urgent_rules,
  coalesce((
    select jsonb_agg(jsonb_build_object('component', x.component, 'points', round(x.raw::numeric, 1),
      'text', x.txt, 'source', x.source, 'source_label', x.source_label, 'ai', x.component = 'danger')
      order by x.raw desc, x.ord)
    from (values
      ('danger', s.p_danger, 1, 'ai_photo',
        case when s.safety_score is not null then 'AI safety check' else 'AI read the photo' end,
        case when s.safety_score is not null
          then case when s.safety_score >= 0.75 then 'High' when s.safety_score >= 0.4 then 'Moderate' else 'Low' end
            || ' safety risk' || s.who_to
          else 'Severity ' || public.fix311_n(coalesce(s.severity,0)) || ' of 5'
            || case when s.who_to = '' then '' else ', risk' || s.who_to end
        end),
      ('trust', s.p_trust, 2, 'status', 'Neighbor photos',
        case when s.still_broken > 0
          then 'City said fixed, ' || public.fix311_n(s.still_broken) || case when s.still_broken = 1 then ' neighbor says no' else ' neighbors say no' end
          else 'City said fixed, neighbors say no' end),
      ('overdue', s.p_overdue, 3, 'city_data', 'City of Chicago data',
        case when s.days_open < 1
          then 'Open ' || public.fix311_n(greatest(1, round(s.days_open::numeric * 24)))
            || case when greatest(1, round(s.days_open::numeric * 24)) = 1 then ' hour' else ' hours' end
          else 'Open ' || public.fix311_n(s.days_open::numeric) || case when round(s.days_open::numeric) = 1 then ' day' else ' days' end
        end
          || ' (' || case when s.typical_days < 1 then 'usually same day' else 'usually ' || public.fix311_n(s.typical_days) end || ')'),
      ('place', s.p_place, 4, 'places', 'Nearby places', 'Near ' || coalesce(s.near_place, 'a school or park')),
      ('community', s.p_community, 5, 'neighbors', 'Neighbors',
        case when s.signatures > 0
          then public.fix311_n(s.neighbor_count) || ' neighbors on this, ' || public.fix311_n(s.signatures) || ' signed'
          else public.fix311_n(s.neighbor_count) || case when s.neighbor_count = 1 then ' neighbor on this' else ' neighbors on this' end end),
      ('hazard', s.p_hazard, 6, 'weather', 'Weather alert', 'Ice during a weather alert')
    ) as x(component, raw, ord, source, source_label, txt)
    where x.raw > 0
  ), '[]'::jsonb) as reasons,
  s.priority_brief,
  s.priority_brief_hash,
  s.safety_score,
  case when s.safety_score is not null then 'safety_score' else 'severity' end as danger_source
from scored s;
grant select on public.report_priority to anon, authenticated;

-- AFTER APPLYING
--   The console runs precompute-drafts once on its first load (drafts every block with open
--   reports and safety-scores the seeded demo reports). To run it on demand from Lovable chat:
--   "Open /city in the preview once" is enough; or ask Lovable to call the precomputeDrafts
--   server function (src/server-fns/draft-work-order.functions.ts).
--   To force a fresh AI draft for every block that isn't in the plan yet:
--     update public.work_orders set ai_model = null where status = 'draft';
--   To re-score safety for the seeded reports:
--     update public.reports set safety_score = null, safety_reason = null where demo_key is not null;
-- PRODUCTION TO-DO: work_orders stays publicly updatable (the plan cart has no real staff auth), so
-- the ai_* columns can be overwritten by a client; move cart writes to a server function first.
