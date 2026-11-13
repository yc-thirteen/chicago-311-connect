-- =============================================================================
-- 001_reports.sql — Fix311 core schema, demo seeds, and realtime
--
-- WHAT IT CREATES (SPEC §9.1):
--   enums   report_status, report_source
--   tables  cities, request_types, reports, report_events, verifications, petitions,
--           petition_signatures, blocks, unit_costs, work_orders, ward_budgets, assumptions
--   seeds   city 'chicago', unit costs (Prototype assumption), ward 5 2027 budget,
--           the 8 Hyde Park demo reports (is_demo = true, demo_key m1..m8)
--   realtime  reports, report_events, work_orders added to supabase_realtime
--
-- Safe to re-run: every statement is guarded (if not exists / on conflict / drop policy if exists).
--
-- RLS: enabled everywhere with PERMISSIVE anonymous read/insert/update policies so the demo
-- works without auth. PRODUCTION TO-DO: replace with authenticated, role-scoped policies
-- (residents insert their own reports; only ward staff update status, budgets, work orders).
-- =============================================================================

-- Enums -----------------------------------------------------------------------
do $$ begin
  create type public.report_status as enum ('reported','crew_assigned','city_complete','verified_fixed','disputed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_source as enum ('photo','voice','shortcut','demo','imported_311');
exception when duplicate_object then null; end $$;

-- Tables ----------------------------------------------------------------------
create table if not exists public.cities (
  id text primary key,                 -- 'chicago'
  name text not null,
  status text not null,                -- 'pilot' | 'next'
  center_lat double precision,
  center_lng double precision,
  open_data_url text,                  -- SODA endpoint for 311
  ward_label text default 'Ward'
);

create table if not exists public.request_types (
  city_id text references public.cities(id),
  sr_type text,
  category text,
  department text,
  primary key (city_id, sr_type)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  city_id text references public.cities(id) default 'chicago',
  category text not null,              -- pothole, streetlight, trash, rodents, graffiti, sidewalk, tree, ice, snow, flooding, other
  kind text,                           -- null | 'road_work'
  sr_type text,
  department text,
  severity int check (severity between 1 and 5),
  title text,
  crew_note text,
  ai_json jsonb,
  ai_confidence real,
  lat double precision not null,
  lng double precision not null,
  address text,
  ward int,
  block_id text,
  segment jsonb,                       -- [[lng,lat], ...] line along the block for road problems
  photo_url text,
  source public.report_source not null,
  status public.report_status not null default 'reported',
  city_sr_number text,
  parent_id uuid references public.reports(id),   -- set when merged as a +1
  plus_ones int default 0,
  neighbors int default 0,             -- people on this report (seeded value; +1 child rows add to it)
  until_label text,                    -- road work: 'Fri'
  expires_at timestamptz,              -- hazards only
  demo_key text unique,                -- links seeded rows to the app's demo markers (m1..m8)
  is_demo boolean default false,
  created_at timestamptz default now()
);
-- Columns added after a first run of an older draft (safe no-ops otherwise).
alter table public.reports add column if not exists kind text;
alter table public.reports add column if not exists segment jsonb;
alter table public.reports add column if not exists neighbors int default 0;
alter table public.reports add column if not exists until_label text;
alter table public.reports add column if not exists demo_key text unique;

create index if not exists reports_city_created_idx on public.reports (city_id, created_at desc);
create index if not exists reports_parent_idx on public.reports (parent_id);

create table if not exists public.report_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports(id) on delete cascade,
  kind text,                           -- reported, plus_one, crew_assigned, city_complete, verify_fixed, verify_broken, funded, city_reply
  actor text,
  note text,
  photo_url text,
  created_at timestamptz default now()
);

create table if not exists public.verifications (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports(id) on delete cascade,
  verdict text check (verdict in ('fixed','still_broken')),
  photo_url text not null,
  lat double precision,
  lng double precision,
  device_id text,
  created_at timestamptz default now()
);

create table if not exists public.petitions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports(id),
  threshold int default 8,
  sent_at timestamptz
);

create table if not exists public.petition_signatures (
  petition_id uuid references public.petitions(id) on delete cascade,
  device_id text,
  display_name text,
  created_at timestamptz default now(),
  primary key (petition_id, device_id)
);

create table if not exists public.blocks (
  id text primary key,
  ward int,
  name text,
  min_lat double precision,
  min_lng double precision,
  max_lat double precision,
  max_lng double precision,
  residents int
);

create table if not exists public.unit_costs (
  item text primary key,
  unit text,
  unit_cost numeric,
  source text
);

create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  block_id text references public.blocks(id),
  ward int,
  treatment text,
  line_items jsonb,
  estimate_total numeric,
  estimate_low numeric,
  estimate_high numeric,
  days_on_site int,
  work_window text,
  crew text,
  status text default 'draft',         -- draft, funded, scheduled, done
  scheduled_month date,
  actual_total numeric,
  completed_at timestamptz,
  is_demo boolean default false
);

create table if not exists public.ward_budgets (
  ward int,
  year int,
  menu_total numeric,
  plan_status text default 'draft',
  primary key (ward, year)
);

create table if not exists public.assumptions (
  key text primary key,
  label text,
  value numeric,
  unit text,
  source text
);

-- Grants: the Data API needs explicit privileges on every public table --------
do $$
declare t text;
begin
  foreach t in array array['cities','request_types','reports','report_events','verifications','petitions',
                           'petition_signatures','blocks','unit_costs','work_orders','ward_budgets','assumptions']
  loop
    execute format('grant select, insert, update on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- RLS: permissive demo policies (PRODUCTION TO-DO: tighten, see header) --------
do $$
declare t text;
begin
  foreach t in array array['cities','request_types','reports','report_events','verifications','petitions',
                           'petition_signatures','blocks','unit_costs','work_orders','ward_budgets','assumptions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "demo read %1$s" on public.%1$I', t);
    execute format('create policy "demo read %1$s" on public.%1$I for select to anon, authenticated using (true)', t);
    execute format('drop policy if exists "demo insert %1$s" on public.%1$I', t);
    execute format('create policy "demo insert %1$s" on public.%1$I for insert to anon, authenticated with check (true)', t);
    execute format('drop policy if exists "demo update %1$s" on public.%1$I', t);
    execute format('create policy "demo update %1$s" on public.%1$I for update to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Realtime: both maps subscribe to report inserts/updates --------------------
do $$
declare t text;
begin
  foreach t in array array['reports','report_events','work_orders'] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
-- Send full rows on update so clients can merge status changes.
alter table public.reports replica identity full;

-- Duplicate search used by find-duplicates (SPEC §9.1, haversine, metres) -----
create or replace function public.nearby_open_reports(p_lat double precision, p_lng double precision, p_category text, p_radius_m double precision)
returns setof public.reports
language sql stable as $$
  select * from public.reports r
  where r.category = p_category
    and r.status <> 'verified_fixed'
    and r.parent_id is null
    and 2 * 6371000 * asin(sqrt(
          power(sin(radians(r.lat - p_lat) / 2), 2) +
          cos(radians(p_lat)) * cos(radians(r.lat)) * power(sin(radians(r.lng - p_lng) / 2), 2)
        )) <= p_radius_m
  order by r.created_at desc
$$;

-- Seeds -----------------------------------------------------------------------
insert into public.cities (id, name, status, center_lat, center_lng, open_data_url, ward_label)
values ('chicago', 'Chicago', 'pilot', 41.78893, -87.59553, 'https://data.cityofchicago.org/resource/v6vf-nfxy.json', 'Ward')
on conflict (id) do update set center_lat = excluded.center_lat, center_lng = excluded.center_lng;

insert into public.unit_costs (item, unit, unit_cost, source) values
  ('overlay',  'sq yd', 42,   'Prototype assumption'),
  ('markings', 'block', 3500, 'Prototype assumption'),
  ('ada',      'ramp',  6000, 'Prototype assumption'),
  ('patch',    'block', 2100, 'Prototype assumption')
on conflict (item) do nothing;

insert into public.assumptions (key, label, value, unit, source) values
  ('contingency', 'Contingency', 0.10, 'share', 'Prototype assumption')
on conflict (key) do nothing;

insert into public.ward_budgets (ward, year, menu_total, plan_status)
values (5, 2027, 1500000, 'draft')
on conflict (ward, year) do nothing;

-- Blocks (match src/lib/ward.ts BLOCKS) ---------------------------------------
insert into public.blocks (id, ward, name, min_lng, min_lat, max_lng, max_lat, residents) values

  ('b-woodlawn-5800', 5, 'S Woodlawn Ave, 5800 block', -87.5972, 41.7877, -87.5956, 41.7898, 410),
  ('b-ellis-5500', 5, 'S Ellis Ave, 5500 block', -87.6021, 41.7932, -87.6005, 41.7953, 280),
  ('b-dorchester-5600', 5, 'S Dorchester Ave, 5600 block', -87.5924, 41.7914, -87.5908, 41.7934, 230),
  ('b-53rd-1500', 5, 'E 53rd St, 1500 block', -87.5895, 41.799, -87.5868, 41.8001, 520),
  ('b-university-5900', 5, 'S University Ave, 5900 block', -87.5988, 41.7859, -87.5972, 41.7879, 190),
  ('b-lakepark-5500', 5, 'S Lake Park Ave, 5500 block', -87.5888, 41.7933, -87.5866, 41.7953, 640)
on conflict (id) do update set name = excluded.name, min_lng = excluded.min_lng, min_lat = excluded.min_lat,
  max_lng = excluded.max_lng, max_lat = excluded.max_lat, residents = excluded.residents;

-- Demo reports (match src/lib/demo-content.ts HYDE_PARK_MARKERS; coordinates verified against OSM) --
insert into public.reports (demo_key, city_id, category, kind, status, lat, lng, title, address, ward, block_id, segment,
                            source, city_sr_number, neighbors, until_label, expires_at, is_demo, created_at) values
  ('m1', 'chicago', 'pothole', null, 'disputed'::public.report_status, 41.78962, -87.59642, 'Pothole in curb lane', 'S Woodlawn Ave & E 58th St', 5, 'b-woodlawn-5800', '[[-87.59642, 41.78962], [-87.59638, 41.7878]]'::jsonb, 'demo'::public.report_source, 'SR26-04417390', 8, null, null, true, now() - interval '23 days'),
  ('m2', 'chicago', 'streetlight', null, 'crew_assigned'::public.report_status, 41.79332, -87.59164, 'Streetlight out', 'S Dorchester Ave & E 56th St', 5, 'b-dorchester-5600', null, 'demo'::public.report_source, null, 3, null, null, true, now() - interval '5 days'),
  ('m3', 'chicago', 'pothole', null, 'reported'::public.report_status, 41.79518, -87.60128, 'Pothole near the corner', 'S Ellis Ave & E 55th St', 5, 'b-ellis-5500', '[[-87.60128, 41.79518], [-87.60135, 41.79321]]'::jsonb, 'demo'::public.report_source, null, 2, null, null, true, now() - interval '1 day'),
  ('m4', 'chicago', 'trash', null, 'city_complete'::public.report_status, 41.79955, -87.58909, 'Dumped mattress in alley', 'E 53rd St & S Harper Ave', 5, 'b-53rd-1500', null, 'demo'::public.report_source, null, 2, null, null, true, now() - interval '1 day'),
  ('m5', 'chicago', 'graffiti', null, 'verified_fixed'::public.report_status, 41.79814, -87.58548, 'Graffiti on viaduct', 'S Cornell Ave & E 54th St', 5, null, null, 'demo'::public.report_source, null, 4, null, null, true, now() - interval '9 days'),
  ('m6', 'chicago', 'ice', null, 'reported'::public.report_status, 41.7952, -87.58754, 'Ice on the road', 'S Lake Park Ave & E 55th St', 5, 'b-lakepark-5500', '[[-87.58754, 41.7952], [-87.58794, 41.79336]]'::jsonb, 'demo'::public.report_source, null, 5, null, now() + interval '2 hours', true, now() - interval '4 hours'),
  ('m7', 'chicago', 'rodents', null, 'reported'::public.report_status, 41.78778, -87.59799, 'Rats near trash carts', 'S University Ave & E 59th St', 5, 'b-university-5900', null, 'demo'::public.report_source, null, 1, null, null, true, now() - interval '3 days'),
  ('m8', 'chicago', 'pothole', 'road_work', 'crew_assigned'::public.report_status, 41.79144, -87.59563, 'Road work on E 57th St', 'E 57th St, Woodlawn to Kimbark', 5, null, '[[-87.59643, 41.79143], [-87.59483, 41.79145]]'::jsonb, 'demo'::public.report_source, null, 0, 'Fri', null, true, now() - interval '2 days')
on conflict (demo_key) do update set
  category = excluded.category, kind = excluded.kind, status = excluded.status, lat = excluded.lat, lng = excluded.lng,
  title = excluded.title, address = excluded.address, block_id = excluded.block_id, segment = excluded.segment,
  city_sr_number = excluded.city_sr_number, neighbors = excluded.neighbors, until_label = excluded.until_label,
  expires_at = excluded.expires_at, is_demo = true;

-- The hero report's petition: 7 of 8 neighbors signed, so one more sends it to the ward office.
insert into public.petitions (report_id, threshold)
select r.id, 8 from public.reports r
where r.demo_key = 'm1' and not exists (select 1 from public.petitions p where p.report_id = r.id);

insert into public.petition_signatures (petition_id, device_id, display_name)
select p.id, 'demo-device-' || n, (array['Maya R.','Dev P.','Luis G.','Grace O.','Sam K.','Ana T.','Theo W.'])[n]
from public.petitions p
join public.reports r on r.id = p.report_id and r.demo_key = 'm1'
cross join generate_series(1, 7) as n
on conflict (petition_id, device_id) do nothing;