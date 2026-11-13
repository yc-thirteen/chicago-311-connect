-- =============================================================================
-- Fix311 · 002_priority.sql — ward priority ranking (SPEC §7.8)
-- =============================================================================
-- Requires 001_reports.sql to be applied first (reports, verifications, petitions,
-- petition_signatures). Safe to re-run: every statement is idempotent.
--
-- Design: AI reads each photo ONCE at intake (analyze-photo writes severity + hazard_to on the
-- report). Ranking is this public formula — the view below makes NO AI calls. It mirrors
-- src/lib/priority.ts exactly (same components, weights, urgent rules, reason strings).
--
-- Creates:
--   tables   places, priority_weights, type_close_times, weather_alerts, ai_calls
--   columns  reports.hazard_to, reports.on_arterial, reports.priority_brief, reports.priority_brief_hash
--   function fix311_distance_m (haversine, metres)
--   views    report_priority (score, components, urgent, urgent_rules, reasons), ai_calls_per_report
--   seeds    sensitive places (verified), ward 5 default weights, median days to close per type
--            (City of Chicago data), demo intake facts + 3 "still broken" photos on the hero report,
--            a Simulated winter weather advisory
-- RLS: permissive demo policies. PRODUCTION TO-DO: restrict writes to staff and service role.
-- =============================================================================

-- Report columns written at intake / by priority-brief -------------------------
alter table public.reports add column if not exists severity int;
alter table public.reports add column if not exists hazard_to text;
alter table public.reports add column if not exists on_arterial boolean not null default false;
alter table public.reports add column if not exists priority_brief text;
alter table public.reports add column if not exists priority_brief_hash text;
do $$ begin
  alter table public.reports add constraint reports_hazard_to_check check (hazard_to in ('cars','bikes','pedestrians'));
exception when duplicate_object then null; end $$;

-- Sensitive places (schools, parks, stations) ---------------------------------
create table if not exists public.places (
  id text primary key,
  name text not null,
  label text not null,          -- short form used in reasons: "Near Bret Harte school"
  kind text not null check (kind in ('school','park','station')),
  lat double precision not null,
  lng double precision not null,
  approx boolean not null default false,   -- true = UI tags it "Simulated"
  source text
);

-- Ward-level weights (sliders in "Ward priorities") ---------------------------
create table if not exists public.priority_weights (
  ward int primary key,
  danger numeric not null default 30,
  trust numeric not null default 20,
  overdue numeric not null default 20,
  place numeric not null default 15,
  community numeric not null default 10,
  hazard numeric not null default 5,
  updated_at timestamptz not null default now()
);

-- Median days to close per City request type (City of Chicago data) ----------
create table if not exists public.type_close_times (
  sr_type text primary key,
  median_days numeric not null,
  n int,
  source text not null default 'City of Chicago data',
  fetched date
);

-- Active weather alerts (weather-alerts function writes here; demo row below) --
create table if not exists public.weather_alerts (
  id uuid primary key default gen_random_uuid(),
  headline text not null,
  severity text,
  starts_at timestamptz default now(),
  expires_at timestamptz not null,
  source text,
  is_demo boolean default false
);

-- Every AI call, so judges can see the exact number of calls per report -------
create table if not exists public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  fn text not null,                   -- 'analyze-photo' | 'priority-brief'
  report_id text,                     -- text: demo ids (m1…) and uuids both fit
  model text,
  input_tokens int default 0,
  output_tokens int default 0,
  cache_read_input_tokens int default 0,
  cache_creation_input_tokens int default 0,
  ms int,
  ok boolean
);
create index if not exists ai_calls_report_idx on public.ai_calls (report_id);

-- Haversine distance in metres --------------------------------------------------
create or replace function public.fix311_distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- en-US integer formatting for reason strings ("1,200 neighbors") -------------
create or replace function public.fix311_n(x numeric)
returns text language sql immutable as $$ select trim(to_char(round(x), 'FM999,999,999,990')) $$;

-- The priority view -------------------------------------------------------------
-- score 0–100 = Σ normalized weight × component (each 0..1):
--   danger    = min(1, severity/5 × {pedestrians 1.3, bikes 1.2, cars 1.0})   ← the only AI input
--   place     = strongest kind within 150 m (school 1, park 0.8, station 0.7)
--   trust     = 1 if disputed
--   overdue   = min(days_open / median_days_for_type, 3) / 3
--   community = min(1, ln(1 + neighbors + signatures) / ln(21))
--   hazard    = 1 if ice/snow while a weather alert is active
-- urgent = any hard rule (see urgent_rules). Closed (verified_fixed) reports, +1 child rows and
-- planned road work (a crew is already on the street) are left out.
-- Order the list with: order by urgent desc, score desc, days_open desc
create or replace view public.report_priority with (security_invoker = true) as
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
    least(1.0, coalesce(b.severity, 0) / 5.0 *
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
    ], null) as rules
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
      'text', x.txt, 'source', x.source) order by x.raw desc, x.ord)
    from (values
      ('danger', s.p_danger, 1, 'ai_photo',
        case s.hazard_to
          when 'pedestrians' then 'Severity ' || public.fix311_n(coalesce(s.severity,0)) || ' of 5, risk to people walking'
          when 'bikes' then 'Severity ' || public.fix311_n(coalesce(s.severity,0)) || ' of 5, risk to bikes'
          when 'cars' then 'Severity ' || public.fix311_n(coalesce(s.severity,0)) || ' of 5, risk to cars'
          else 'Severity ' || public.fix311_n(coalesce(s.severity,0)) || ' of 5' end),
      ('trust', s.p_trust, 2, 'status',
        case when s.still_broken > 0
          then 'City said fixed, ' || public.fix311_n(s.still_broken) || case when s.still_broken = 1 then ' neighbor says no' else ' neighbors say no' end
          else 'City said fixed, neighbors say no' end),
      ('overdue', s.p_overdue, 3, 'city_data',
        case when s.days_open < 1
          then 'Open ' || public.fix311_n(greatest(1, round(s.days_open::numeric * 24)))
            || case when greatest(1, round(s.days_open::numeric * 24)) = 1 then ' hour' else ' hours' end
          else 'Open ' || public.fix311_n(s.days_open::numeric) || case when round(s.days_open::numeric) = 1 then ' day' else ' days' end
        end
          || ' (' || case when s.typical_days < 1 then 'usually same day' else 'usually ' || public.fix311_n(s.typical_days) end || ')'),
      ('place', s.p_place, 4, 'places', 'Near ' || coalesce(s.near_place, 'a school or park')),
      ('community', s.p_community, 5, 'neighbors',
        case when s.signatures > 0
          then public.fix311_n(s.neighbor_count) || ' neighbors on this, ' || public.fix311_n(s.signatures) || ' signed'
          else public.fix311_n(s.neighbor_count) || case when s.neighbor_count = 1 then ' neighbor on this' else ' neighbors on this' end end),
      ('hazard', s.p_hazard, 6, 'weather', 'Ice during a weather alert')
    ) as x(component, raw, ord, source, txt)
    where x.raw > 0
  ), '[]'::jsonb) as reasons,
  s.priority_brief,
  s.priority_brief_hash
from scored s;

-- AI calls per report (tell judges the exact count) -----------------------------
-- Expected in the demo: analyze-photo = 1 per new report, 0 per +1; priority-brief = 0, or 1 after
-- the first "Why is this urgent?" click (reused until the report changes). Ranking = 0.
create or replace view public.ai_calls_per_report with (security_invoker = true) as
select
  report_id,
  count(*) as calls,
  count(*) filter (where fn = 'analyze-photo') as intake_calls,
  count(*) filter (where fn = 'priority-brief') as brief_calls,
  count(*) filter (where not ok) as failed_calls,
  sum(input_tokens) as input_tokens,
  sum(output_tokens) as output_tokens,
  sum(cache_read_input_tokens) as cache_read_input_tokens
from public.ai_calls
group by report_id;
-- Ad hoc: select report_id, calls, intake_calls, brief_calls from public.ai_calls_per_report order by calls desc;

-- Grants: the Data API needs explicit privileges on every public table --------
do $$
declare t text;
begin
  foreach t in array array['places','priority_weights','type_close_times','weather_alerts','ai_calls'] loop
    execute format('grant select, insert, update on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- RLS: permissive demo policies (PRODUCTION TO-DO: tighten) --------------------
do $$
declare t text;
begin
  foreach t in array array['places','priority_weights','type_close_times','weather_alerts','ai_calls'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "demo read %1$s" on public.%1$I', t);
    execute format('create policy "demo read %1$s" on public.%1$I for select to anon, authenticated using (true)', t);
    execute format('drop policy if exists "demo insert %1$s" on public.%1$I', t);
    execute format('create policy "demo insert %1$s" on public.%1$I for insert to anon, authenticated with check (true)', t);
    execute format('drop policy if exists "demo update %1$s" on public.%1$I', t);
    execute format('create policy "demo update %1$s" on public.%1$I for update to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;
grant select on public.report_priority, public.ai_calls_per_report to anon, authenticated;

-- Seeds -------------------------------------------------------------------------
insert into public.places (id, name, label, kind, lat, lng, approx, source) values
  ('bret-harte', 'Bret Harte Elementary School', 'Bret Harte school', 'school', 41.793679, -87.5866244, false, 'OpenStreetMap Nominatim, verified 2026-11-12'),
  ('ray', 'William H. Ray Elementary School', 'Ray school', 'school', 41.7922672, -87.5943349, false, 'OpenStreetMap Nominatim, verified 2026-11-12'),
  ('kenwood', 'Kenwood Academy', 'Kenwood Academy', 'school', 41.8039551, -87.5895086, false, 'OpenStreetMap Nominatim, verified 2026-11-12'),
  ('murray', 'Murray Language Academy', 'Murray school', 'school', 41.7987753, -87.5930218, false, 'OpenStreetMap Nominatim, verified 2026-11-12'),
  ('lab', 'University of Chicago Laboratory Schools', 'the Lab School', 'school', 41.788546, -87.5931348, false, 'OpenStreetMap Nominatim, verified 2026-11-12'),
  ('nichols', 'Nichols Park', 'Nichols Park', 'park', 41.7970294, -87.5941778, false, 'OpenStreetMap Nominatim, verified 2026-11-12'),
  ('midway', 'Midway Plaisance', 'the Midway', 'park', 41.7875691, -87.5939421, true, 'Simulated (approximate point)'),
  ('harold-washington', 'Harold Washington Park', 'Harold Washington Park', 'park', 41.8026101, -87.5826483, false, 'OpenStreetMap Nominatim, verified 2026-11-12'),
  ('metra-55', 'Metra 55th-56th-57th St station', 'the 55th-56th-57th St Metra', 'station', 41.7925061, -87.5877553, false, 'OpenStreetMap Nominatim, verified 2026-11-12'),
  ('metra-59', 'Metra 59th St (University of Chicago) station', 'the 59th St Metra', 'station', 41.7873718, -87.5889215, false, 'OpenStreetMap Nominatim, verified 2026-11-12')
on conflict (id) do update set name = excluded.name, label = excluded.label, kind = excluded.kind,
  lat = excluded.lat, lng = excluded.lng, approx = excluded.approx, source = excluded.source;

insert into public.priority_weights (ward) values (5) on conflict (ward) do nothing;

-- Median days to close: completed, non-duplicate requests created since 2025-11-12 within
-- 2.5 km of Harper Center (311 Service Requests v6vf-nfxy, fetched 2026-11-12).
insert into public.type_close_times (sr_type, median_days, n, source, fetched) values
  ('Pothole in Street Complaint', 7.03, 743, 'City of Chicago data', date '2026-11-12'),
  ('Alley Pothole Complaint', 10.91, 61, 'City of Chicago data', date '2026-11-12'),
  ('Street Light Out Complaint', 3.77, 844, 'City of Chicago data', date '2026-11-12'),
  ('Fly Dumping Complaint', 5.73, 298, 'City of Chicago data', date '2026-11-12'),
  ('Rodent Baiting/Rat Complaint', 3.02, 702, 'City of Chicago data', date '2026-11-12'),
  ('Graffiti Removal Request', 0.49, 559, 'City of Chicago data', date '2026-11-12'),
  ('Ice and Snow Removal Request', 0.19, 264, 'City of Chicago data', date '2026-11-12'),
  ('Sidewalk Inspection Request', 188.23, 29, 'City of Chicago data', date '2026-11-12'),
  ('Tree Debris Clean-Up Request', 3.46, 1140, 'City of Chicago data', date '2026-11-12'),
  ('Water On Street Complaint', 1.38, 351, 'City of Chicago data', date '2026-11-12')
on conflict (sr_type) do update set median_days = excluded.median_days, n = excluded.n, fetched = excluded.fetched;

-- Demo intake facts (Simulated; analyze-photo writes these for real reports) ----
update public.reports r set
  severity = v.severity, hazard_to = v.hazard_to, sr_type = coalesce(r.sr_type, v.sr_type), on_arterial = v.on_arterial
from (values
  ('m1', 4, 'bikes',       'Pothole in Street Complaint',  false),
  ('m2', 2, 'pedestrians', 'Street Light Out Complaint',   false),
  ('m3', 3, 'cars',        'Pothole in Street Complaint',  false),
  ('m4', 2, 'pedestrians', 'Fly Dumping Complaint',        false),
  ('m5', 1, 'pedestrians', 'Graffiti Removal Request',     false),
  ('m6', 3, 'cars',        'Ice and Snow Removal Request', true),
  ('m7', 2, 'pedestrians', 'Rodent Baiting/Rat Complaint', false)
) as v(demo_key, severity, hazard_to, sr_type, on_arterial)
where r.demo_key = v.demo_key;

-- The hero report (m1, S Woodlawn Ave & E 58th St): 3 neighbors sent "still broken" photos.
insert into public.verifications (report_id, verdict, photo_url, lat, lng, device_id, created_at)
select r.id, 'still_broken', '/demo/neighbor-2.webp', r.lat, r.lng, 'demo-device-' || n, now() - (n || ' days')::interval
from public.reports r cross join generate_series(1, 3) as n
where r.demo_key = 'm1'
  and not exists (select 1 from public.verifications v where v.report_id = r.id and v.device_id = 'demo-device-' || n);

-- Simulated winter weather advisory for the demo (the weather-alerts function replaces it).
insert into public.weather_alerts (headline, severity, starts_at, expires_at, source, is_demo)
select 'Winter weather advisory until 6 pm', 'Moderate', now() - interval '1 hour', now() + interval '7 days', 'Simulated', true
where not exists (select 1 from public.weather_alerts where is_demo);
-- Between rehearsals: delete from public.weather_alerts where is_demo;  (turns the ice rule off)