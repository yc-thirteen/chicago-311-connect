-- =============================================================================
-- 009_repair_history.sql — completed City repairs (Simulated history) for cost and time
-- prediction that learns (src/lib/prediction.ts) and the City Report.
--
-- HOW TO APPLY: in Lovable chat: "Apply docs/sql/009_repair_history.sql as a database migration,
-- exactly as written." Independent of 001–008.
--
-- WHAT IT CREATES
--   table     repair_history (one row per completed repair; columns mirror CompletedRepair in
--             src/lib/repair-history.ts), is_demo, origin ('seed' | 'demo')
--   realtime  repair_history added to supabase_realtime ("Mark completed" shows in every tab)
--   seed      400 rows, origin 'seed', is_demo = true, ids rh-YYYY-NNN, generated from
--             src/lib/repair-history-seed.ts (generateRepairHistory(311)) so the app and the
--             database agree. All Simulated. Regenerate this file if the generator changes.
--
-- SECURITY (RLS on)
--   - anon/authenticated may SELECT every row (repair costs and timelines are public).
--   - anon/authenticated may INSERT only demo completions ("Mark completed" in the Government
--     Console): origin = 'demo', is_demo = true, id 'demo-…', completed within a day of now,
--     sane sizes, costs and days. No UPDATE, no DELETE.
--   - No personal data: places are street segments, crews are crew names.
--
-- DEMO RESET: delete from public.repair_history where origin = 'demo';
-- PRODUCTION TO-DO: completions come from the work order system with staff auth, not the browser.
--
-- Safe to re-run.
-- =============================================================================

-- 1. Table ---------------------------------------------------------------------------
create table if not exists public.repair_history (
  id text primary key,
  type text not null,
  location text not null,
  area_id text not null,
  lat double precision not null,
  lng double precision not null,
  crew text not null,
  size numeric not null,
  size_unit text not null,
  quantities jsonb not null default '{}'::jsonb,
  reported_on date not null,
  started_on date not null,
  completed_on date not null,
  predicted_cost numeric not null,
  actual_cost numeric not null,
  predicted_days numeric not null,
  actual_days numeric not null,
  verified_by_residents boolean not null default false,
  verified_on date,
  origin text not null default 'demo',
  is_demo boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists repair_history_completed_idx on public.repair_history (completed_on);
create index if not exists repair_history_type_completed_idx on public.repair_history (type, completed_on);
create index if not exists repair_history_area_idx on public.repair_history (area_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'repair_history_type_check') then
    alter table public.repair_history add constraint repair_history_type_check
      check (type in ('road', 'streetlights', 'trees', 'sidewalks'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'repair_history_origin_check') then
    alter table public.repair_history add constraint repair_history_origin_check
      check (origin in ('seed', 'demo'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'repair_history_dates_check') then
    alter table public.repair_history add constraint repair_history_dates_check
      check (reported_on <= started_on and started_on <= completed_on
             and (verified_on is null or verified_on >= completed_on));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'repair_history_values_check') then
    alter table public.repair_history add constraint repair_history_values_check
      check (size > 0 and size <= 100000
             and predicted_cost > 0 and predicted_cost <= 10000000
             and actual_cost > 0 and actual_cost <= 10000000
             and predicted_days > 0 and predicted_days <= 365
             and actual_days > 0 and actual_days <= 365);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'repair_history_text_len') then
    alter table public.repair_history add constraint repair_history_text_len
      check (char_length(id) <= 64 and char_length(location) <= 120 and char_length(area_id) <= 80
             and char_length(crew) <= 80 and char_length(size_unit) <= 20
             and location !~* '(https?://|www\.)' and crew !~* '(https?://|www\.)');
  end if;
end $$;

-- 2. RLS: public read; public insert of demo completions only -------------------------
alter table public.repair_history enable row level security;

drop policy if exists "public read repair history" on public.repair_history;
create policy "public read repair history" on public.repair_history
  for select to anon, authenticated
  using (true);

drop policy if exists "demo completions" on public.repair_history;
create policy "demo completions" on public.repair_history
  for insert to anon, authenticated
  with check (
    origin = 'demo'
    and is_demo = true
    and id ~ '^demo-[A-Za-z0-9-]{6,58}$'
    and completed_on between (now() at time zone 'America/Chicago')::date - 1
                         and (now() at time zone 'America/Chicago')::date + 1
    and pg_column_size(quantities) <= 2000
  );

revoke update, delete, truncate on public.repair_history from anon, authenticated;
grant select, insert on public.repair_history to anon, authenticated;

-- 3. Realtime --------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'repair_history'
  ) then
    alter publication supabase_realtime add table public.repair_history;
  end if;
end $$;

-- 4. Seed: 400 completed repairs, Jan 2024 – Nov 2026 (Simulated) -------------------
insert into public.repair_history
  (id, type, location, area_id, lat, lng, crew, size, size_unit, quantities,
   reported_on, started_on, completed_on, predicted_cost, actual_cost, predicted_days, actual_days,
   verified_by_residents, verified_on, origin, is_demo)
select v.id, v.type, v.location, v.area_id, v.lat, v.lng, v.crew, v.size, v.size_unit, v.quantities,
       v.reported_on::date, v.started_on::date, v.completed_on::date, v.predicted_cost, v.actual_cost,
       v.predicted_days, v.actual_days, v.verified_by_residents, v.verified_on::date, 'seed', true
from (values
  ('rh-2024-001', 'trees', 'S Cottage Grove Ave, 57th–58th', 'seg-cottage-grove-5700', 41.79019, -87.60676, 'Streets & San Forestry Crew 4', 4, 'trees', '{"removals":2,"plantings":2}'::jsonb, '2023-08-20', '2023-12-25', '2024-01-05', 4400, 5900, 2.7, 2, false, null),
  ('rh-2024-002', 'trees', 'E 53rd St, Harper–Lake Park', 'b-53rd-1500', 41.79935, -87.58832, 'Streets & San Forestry Crew 4', 12, 'trees', '{"removals":5,"plantings":7}'::jsonb, '2023-11-24', '2024-01-15', '2024-01-19', 13400, 16100, 5, 4, false, null),
  ('rh-2024-003', 'streetlights', 'E 55th St, Ellis–Woodlawn', 'b-55th-ellis-woodlawn', 41.79559, -87.59838, 'CDOT Electrical Crew 11', 3, 'lights', '{"lights":3,"poles":1}'::jsonb, '2023-11-03', '2024-01-15', '2024-01-19', 5400, 9800, 1.2, 2, false, null),
  ('rh-2024-004', 'sidewalks', 'S Greenwood Ave, 53rd–54th', 'seg-greenwood-5300', 41.79789, -87.59962, 'CDOT Sidewalk Crew 1', 1200, 'sq ft', '{"sidewalk":500,"ada":2}'::jsonb, '2023-10-21', '2024-01-11', '2024-01-23', 22200, 19000, 4.3, 3, false, null),
  ('rh-2024-005', 'road', 'E 59th St, Harper–Stony Island', 'seg-59-harper', 41.78758, -87.58781, 'CDOT Paving Crew 5', 60, 'sq yd', '{"patch":1}'::jsonb, '2023-12-22', '2024-01-23', '2024-01-24', 2500, 3000, 0.5, 1, false, null),
  ('rh-2024-006', 'streetlights', 'S Drexel Ave, 54th–55th', 'seg-drexel-5400', 41.79614, -87.60381, 'CDOT Electrical Crew 3', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2023-12-03', '2024-01-18', '2024-01-25', 28000, 35700, 6.4, 5, false, null),
  ('rh-2024-007', 'streetlights', 'S University Ave, 59th–60th', 'b-university-5900', 41.78729, -87.59811, 'CDOT Electrical Crew 7', 12, 'lights', '{"lights":12}'::jsonb, '2023-12-14', '2024-01-24', '2024-01-26', 22500, 36200, 2, 3, true, '2024-01-27'),
  ('rh-2024-008', 'road', 'S Cottage Grove Ave, 56th–57th', 'seg-cottage-grove-5600', 41.79214, -87.60662, 'CDOT Pothole Crew 21', 90, 'sq yd', '{"patch":2}'::jsonb, '2023-11-17', '2024-01-23', '2024-01-26', 2800, 4600, 0.8, 2, false, null),
  ('rh-2024-009', 'road', 'S Dorchester Ave, 58th–59th', 'seg-dorchester-5800', 41.78862, -87.59143, 'CDOT Pothole Crew 21', 49, 'sq yd', '{"patch":1}'::jsonb, '2023-12-27', '2024-01-26', '2024-01-29', 1600, 2500, 1.6, 2, false, null),
  ('rh-2024-010', 'sidewalks', 'S Kimbark Ave, 59th–60th', 'seg-kimbark-5900', 41.7872, -87.59494, 'CDOT Sidewalk Crew 1', 750, 'sq ft', '{"sidewalk":750}'::jsonb, '2023-11-27', '2024-01-10', '2024-01-29', 10800, 15200, 1.8, 3, true, '2024-02-02'),
  ('rh-2024-011', 'streetlights', 'S University Ave, 53rd–54th', 'seg-university-5300', 41.79808, -87.59801, 'CDOT Electrical Crew 3', 3, 'lights', '{"lights":3}'::jsonb, '2023-10-14', '2024-01-22', '2024-01-29', 8400, 10600, 1.3, 2, false, null),
  ('rh-2024-012', 'road', 'S Dorchester Ave, 54th–55th', 'seg-dorchester-5400', 41.79588, -87.59169, 'CDOT Paving Crew 9', 35, 'sq yd', '{"patch":1}'::jsonb, '2023-10-08', '2024-01-25', '2024-01-30', 1300, 1600, 0.5, 1, false, null),
  ('rh-2024-013', 'road', 'S Kenwood Ave, 58th–59th', 'seg-kenwood-5800', 41.78846, -87.59331, 'CDOT Paving Crew 5', 59, 'sq yd', '{"patch":1}'::jsonb, '2024-01-16', '2024-01-29', '2024-01-30', 1600, 2800, 1, 2, true, '2024-02-06'),
  ('rh-2024-014', 'trees', 'E 59th St, Ingleside–Ellis', 'seg-59-ingleside', 41.7881, -87.60212, 'Streets & San Forestry Crew 4', 4, 'trees', '{"removals":2,"plantings":2}'::jsonb, '2024-01-07', '2024-01-31', '2024-02-02', 6500, 4900, 2.4, 2, true, '2024-02-09'),
  ('rh-2024-015', 'streetlights', 'S Drexel Ave, 58th–59th', 'seg-drexel-5800', 41.78879, -87.60382, 'CDOT Electrical Crew 7', 6, 'lights', '{"lights":6,"poles":2}'::jsonb, '2023-10-09', '2024-01-26', '2024-02-08', 10900, 20000, 1.6, 2, false, null),
  ('rh-2024-016', 'streetlights', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79091, -87.58636, 'CDOT Electrical Crew 3', 1, 'lights', '{"lights":1,"poles":1}'::jsonb, '2023-12-20', '2024-01-25', '2024-02-12', 2300, 3000, 0.9, 1, true, '2024-02-18'),
  ('rh-2024-017', 'streetlights', 'S Woodlawn Ave, 58th–59th', 'b-woodlawn-5800', 41.78905, -87.59632, 'CDOT Electrical Crew 7', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2023-11-21', '2024-02-05', '2024-02-14', 60000, 42600, 2.3, 4, false, null),
  ('rh-2024-018', 'sidewalks', 'S Drexel Ave, 53rd–54th', 'seg-drexel-5300', 41.79783, -87.60391, 'CDOT Sidewalk Crew 6', 900, 'sq ft', '{"sidewalk":900}'::jsonb, '2023-12-16', '2024-02-12', '2024-02-16', 13100, 14300, 2.9, 2, false, null),
  ('rh-2024-019', 'streetlights', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.79931, -87.5981, 'CDOT Electrical Crew 11', 6, 'lights', '{"lights":6}'::jsonb, '2023-11-30', '2024-02-08', '2024-02-23', 18000, 23000, 1.8, 3, false, null),
  ('rh-2024-020', 'road', 'S Kenwood Ave, 59th–60th', 'seg-kenwood-5900', 41.78675, -87.5933, 'CDOT Paving Crew 5', 3100, 'sq yd', '{"overlay":3100,"markings":1,"ada":2}'::jsonb, '2023-11-07', '2024-01-30', '2024-02-26', 172000, 193200, 3.9, 5, false, null),
  ('rh-2024-021', 'trees', 'S Greenwood Ave, 53rd–54th', 'seg-greenwood-5300', 41.79808, -87.59958, 'Streets & San Forestry Crew 8', 12, 'trees', '{"removals":5,"plantings":7}'::jsonb, '2024-02-12', '2024-02-22', '2024-02-29', 9700, 15800, 1.6, 3, false, null),
  ('rh-2024-022', 'trees', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79393, -87.58783, 'Streets & San Forestry Crew 4', 8, 'trees', '{"removals":3,"plantings":5}'::jsonb, '2024-01-16', '2024-02-28', '2024-03-01', 8100, 10900, 1.6, 2, false, null),
  ('rh-2024-023', 'trees', 'E 61st St, Kenwood–Dorchester', 'seg-61-kenwood', 41.78382, -87.59233, 'Streets & San Forestry Crew 4', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2023-11-22', '2024-02-29', '2024-03-04', 2100, 2900, 0.5, 1, false, null),
  ('rh-2024-024', 'road', 'S University Ave, 55th–56th', 'seg-university-5500', 41.79389, -87.59818, 'CDOT Paving Crew 2', 115, 'sq yd', '{"patch":2}'::jsonb, '2023-11-23', '2024-02-27', '2024-03-04', 3600, 5100, 0.9, 2, false, null),
  ('rh-2024-025', 'trees', 'S Dorchester Ave, 52nd–53rd', 'seg-dorchester-5200', 41.79988, -87.59155, 'Streets & San Forestry Crew 8', 4, 'trees', '{"removals":2,"plantings":2}'::jsonb, '2024-01-30', '2024-02-28', '2024-03-08', 4400, 5700, 1.5, 2, false, null),
  ('rh-2024-026', 'road', 'S Stony Island Ave, 57th–58th', 'seg-stony-island-5700', 41.79055, -87.58669, 'CDOT Paving Crew 9', 135, 'sq yd', '{"patch":3}'::jsonb, '2024-02-09', '2024-03-06', '2024-03-11', 4000, 5700, 2.3, 2, false, null),
  ('rh-2024-027', 'road', 'S Woodlawn Ave, 58th–59th', 'b-woodlawn-5800', 41.78885, -87.59647, 'CDOT Pothole Crew 14', 51, 'sq yd', '{"patch":1}'::jsonb, '2023-12-08', '2024-03-11', '2024-03-12', 2000, 2400, 1.1, 2, false, null),
  ('rh-2024-028', 'road', 'S Cottage Grove Ave, 56th–57th', 'seg-cottage-grove-5600', 41.79239, -87.60645, 'CDOT Paving Crew 2', 118, 'sq yd', '{"patch":2}'::jsonb, '2024-02-10', '2024-03-11', '2024-03-13', 4100, 5200, 3.1, 2, false, null),
  ('rh-2024-029', 'streetlights', 'S Cottage Grove Ave, 53rd–54th', 'seg-cottage-grove-5300', 41.79793, -87.60674, 'CDOT Electrical Crew 11', 2, 'lights', '{"lights":2}'::jsonb, '2023-12-24', '2024-03-06', '2024-03-15', 5100, 7200, 0.6, 1, false, null),
  ('rh-2024-030', 'trees', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.80001, -87.5981, 'Streets & San Forestry Crew 4', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2024-01-04', '2024-03-11', '2024-03-22', 3600, 4900, 2.7, 2, false, null),
  ('rh-2024-031', 'streetlights', 'S Kenwood Ave, 52nd–53rd', 'seg-kenwood-5200', 41.79958, -87.59316, 'CDOT Electrical Crew 3', 3, 'lights', '{"lights":3}'::jsonb, '2024-02-01', '2024-03-08', '2024-03-26', 6600, 10000, 0.9, 1, false, null),
  ('rh-2024-032', 'streetlights', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79442, -87.58774, 'CDOT Electrical Crew 7', 8, 'lights', '{"lights":8}'::jsonb, '2024-01-18', '2024-03-12', '2024-03-27', 14900, 23200, 1.8, 3, false, null),
  ('rh-2024-033', 'road', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79392, -87.5878, 'CDOT Paving Crew 5', 124, 'sq yd', '{"patch":2}'::jsonb, '2024-01-08', '2024-03-29', '2024-04-03', 5600, 5000, 0.5, 1, false, null),
  ('rh-2024-034', 'road', 'S University Ave, 59th–60th', 'b-university-5900', 41.78669, -87.59791, 'CDOT Pothole Crew 21', 51, 'sq yd', '{"patch":1}'::jsonb, '2024-03-10', '2024-04-05', '2024-04-05', 2200, 2400, 0.6, 1, false, null),
  ('rh-2024-035', 'road', 'E 59th St, Drexel–Ingleside', 'seg-59-drexel', 41.78783, -87.60333, 'CDOT Paving Crew 2', 7000, 'sq yd', '{"overlay":7000,"markings":3}'::jsonb, '2023-12-13', '2024-03-12', '2024-04-11', 401700, 337100, 4.9, 8, false, null),
  ('rh-2024-036', 'road', 'S Harper Ave, 56th–57th', 'seg-harper-5600', 41.79247, -87.58869, 'CDOT Paving Crew 5', 7100, 'sq yd', '{"overlay":7100,"markings":3,"ada":6}'::jsonb, '2023-12-14', '2024-03-13', '2024-04-11', 293600, 410000, 3.7, 7, true, '2024-04-22'),
  ('rh-2024-037', 'road', 'E 57th St, Woodlawn–Kimbark', 'seg-57-woodlawn', 41.79142, -87.59543, 'CDOT Pothole Crew 14', 215, 'sq yd', '{"patch":3}'::jsonb, '2023-12-29', '2024-04-10', '2024-04-12', 8000, 8900, 1.1, 2, false, null),
  ('rh-2024-038', 'trees', 'S University Ave, 58th–59th', 'seg-university-5800', 41.78878, -87.59794, 'Streets & San Forestry Crew 4', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2024-03-16', '2024-04-02', '2024-04-15', 1700, 2900, 0.8, 1, true, '2024-04-26'),
  ('rh-2024-039', 'sidewalks', 'S Kimbark Ave, 57th–58th', 'seg-kimbark-5700', 41.79093, -87.59476, 'CDOT Sidewalk Crew 6', 450, 'sq ft', '{"sidewalk":450}'::jsonb, '2024-03-02', '2024-04-09', '2024-04-16', 7000, 7900, 1, 2, false, null),
  ('rh-2024-040', 'sidewalks', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79065, -87.58658, 'CDOT Sidewalk Crew 6', 1150, 'sq ft', '{"sidewalk":450,"ada":2}'::jsonb, '2024-02-29', '2024-04-09', '2024-04-19', 13200, 21400, 2.2, 3, false, null),
  ('rh-2024-041', 'road', 'S Greenwood Ave, 53rd–54th', 'seg-greenwood-5300', 41.79792, -87.59945, 'CDOT Paving Crew 5', 2300, 'sq yd', '{"overlay":2300,"markings":1}'::jsonb, '2023-12-22', '2024-04-03', '2024-04-19', 149500, 120600, 3.8, 5, false, null),
  ('rh-2024-042', 'road', 'S Greenwood Ave, 53rd–54th', 'seg-greenwood-5300', 41.79808, -87.59945, 'CDOT Paving Crew 5', 1750, 'sq yd', '{"overlay":1750,"markings":1,"ada":2}'::jsonb, '2023-12-27', '2024-04-01', '2024-04-26', 73300, 87900, 1.9, 3, false, null),
  ('rh-2024-043', 'streetlights', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.79956, -87.59803, 'CDOT Electrical Crew 7', 3, 'lights', '{"lights":3}'::jsonb, '2024-03-23', '2024-04-15', '2024-04-26', 6500, 9700, 1, 2, true, '2024-05-02'),
  ('rh-2024-044', 'streetlights', 'S Ellis Ave, 61st–62nd', 'seg-ellis-6100', 41.78322, -87.60114, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2,"poles":1}'::jsonb, '2024-01-26', '2024-04-10', '2024-04-29', 5100, 6800, 0.6, 1, false, null),
  ('rh-2024-045', 'trees', 'S Cottage Grove Ave, 60th–61st', 'seg-cottage-grove-6000', 41.78497, -87.60667, 'Streets & San Forestry Crew 4', 1, 'trees', '{"plantings":1}'::jsonb, '2024-02-12', '2024-04-22', '2024-05-01', 1100, 1200, 0.6, 1, false, null),
  ('rh-2024-046', 'trees', 'S Cornell Ave, 54th–55th', 'seg-cornell-5400', 41.79575, -87.58382, 'Streets & San Forestry Crew 8', 4, 'trees', '{"removals":2,"plantings":2}'::jsonb, '2024-02-10', '2024-04-25', '2024-05-02', 3700, 5700, 2.7, 2, false, null),
  ('rh-2024-047', 'road', 'E 59th St, Cottage Grove–Drexel', 'seg-59-cottage-grove', 41.78754, -87.60535, 'CDOT Pothole Crew 14', 2750, 'sq yd', '{"overlay":2750,"markings":1}'::jsonb, '2024-02-22', '2024-04-17', '2024-05-03', 182100, 142400, 5.7, 4, false, null),
  ('rh-2024-048', 'road', 'S Cottage Grove Ave, 52nd–53rd', 'seg-cottage-grove-5200', 41.79938, -87.60679, 'CDOT Paving Crew 5', 31, 'sq yd', '{"patch":1}'::jsonb, '2024-04-14', '2024-05-03', '2024-05-06', 900, 1100, 0.6, 1, false, null),
  ('rh-2024-049', 'road', 'S Kenwood Ave, 58th–59th', 'seg-kenwood-5800', 41.78869, -87.59311, 'CDOT Paving Crew 2', 57, 'sq yd', '{"patch":1}'::jsonb, '2024-01-31', '2024-05-10', '2024-05-10', 1700, 2800, 0.6, 1, true, '2024-05-14'),
  ('rh-2024-050', 'sidewalks', 'E 57th St, Blackstone–Harper', 'seg-57-blackstone', 41.79171, -87.58948, 'CDOT Sidewalk Crew 6', 1250, 'sq ft', '{"sidewalk":900,"ada":1}'::jsonb, '2024-01-24', '2024-04-30', '2024-05-13', 23300, 25700, 2, 3, false, null),
  ('rh-2024-051', 'road', 'S University Ave, 57th–58th', 'seg-university-5700', 41.79031, -87.59802, 'CDOT Pothole Crew 21', 56, 'sq yd', '{"patch":1}'::jsonb, '2024-03-30', '2024-05-10', '2024-05-13', 1500, 2400, 0.5, 1, false, null),
  ('rh-2024-052', 'streetlights', 'S Drexel Ave, 51st–52nd', 'seg-drexel-5100', 41.80135, -87.60394, 'CDOT Electrical Crew 7', 1, 'lights', '{"lights":1}'::jsonb, '2024-02-03', '2024-05-09', '2024-05-15', 2500, 4200, 1.2, 2, true, '2024-05-24'),
  ('rh-2024-053', 'road', 'S Blackstone Ave, 62nd–63rd', 'seg-blackstone-6200', 41.78145, -87.59006, 'CDOT Pothole Crew 21', 3300, 'sq yd', '{"overlay":3300,"markings":2,"ada":4}'::jsonb, '2024-01-29', '2024-04-17', '2024-05-17', 146400, 193600, 2.6, 4, false, null),
  ('rh-2024-054', 'road', 'S Dorchester Ave, 59th–60th', 'seg-dorchester-5900', 41.78692, -87.59178, 'CDOT Paving Crew 5', 41, 'sq yd', '{"patch":1}'::jsonb, '2024-03-02', '2024-05-22', '2024-05-24', 1000, 1600, 1.4, 1, true, '2024-05-28'),
  ('rh-2024-055', 'road', 'S Drexel Ave, 62nd–63rd', 'seg-drexel-6200', 41.78119, -87.60396, 'CDOT Pothole Crew 14', 68, 'sq yd', '{"patch":1}'::jsonb, '2024-04-09', '2024-05-30', '2024-05-30', 2000, 2600, 0.9, 1, false, null),
  ('rh-2024-056', 'streetlights', 'E 61st St, Drexel–Ingleside', 'seg-61-drexel', 41.78386, -87.60317, 'CDOT Electrical Crew 11', 6, 'lights', '{"lights":6,"poles":2}'::jsonb, '2024-05-05', '2024-05-29', '2024-05-31', 11600, 20300, 1.4, 2, false, null),
  ('rh-2024-057', 'road', 'S University Ave, 62nd–63rd', 'seg-university-6200', 41.7817, -87.59802, 'CDOT Pothole Crew 14', 1600, 'sq yd', '{"overlay":1600,"markings":1,"ada":2}'::jsonb, '2024-04-09', '2024-05-07', '2024-05-31', 50300, 89900, 3.3, 3, false, null),
  ('rh-2024-058', 'road', 'S Kimbark Ave, 54th–55th', 'b-kimbark-5400', 41.79707, -87.59483, 'CDOT Paving Crew 2', 89, 'sq yd', '{"patch":2}'::jsonb, '2024-03-12', '2024-06-03', '2024-06-04', 2300, 3600, 1.2, 2, true, '2024-06-05'),
  ('rh-2024-059', 'road', 'S Drexel Ave, 54th–55th', 'seg-drexel-5400', 41.79635, -87.60394, 'CDOT Paving Crew 9', 48, 'sq yd', '{"patch":1}'::jsonb, '2024-04-27', '2024-06-18', '2024-06-18', 1200, 1900, 0.9, 1, true, '2024-06-26'),
  ('rh-2024-060', 'road', 'S Drexel Ave, 62nd–63rd', 'seg-drexel-6200', 41.78171, -87.60405, 'CDOT Paving Crew 9', 2800, 'sq yd', '{"overlay":2800,"markings":1,"ada":2}'::jsonb, '2024-04-20', '2024-05-28', '2024-06-18', 109600, 149300, 3.6, 4, true, '2024-06-24'),
  ('rh-2024-061', 'streetlights', 'S Kenwood Ave, 57th–58th', 'seg-kenwood-5700', 41.79094, -87.59331, 'CDOT Electrical Crew 3', 3, 'lights', '{"lights":3}'::jsonb, '2024-04-09', '2024-06-13', '2024-06-18', 12600, 11000, 1.8, 2, true, '2024-06-21'),
  ('rh-2024-062', 'road', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79408, -87.58758, 'CDOT Paving Crew 5', 52, 'sq yd', '{"patch":1}'::jsonb, '2024-05-04', '2024-06-17', '2024-06-20', 1300, 2300, 1.2, 1, false, null),
  ('rh-2024-063', 'streetlights', 'S Dorchester Ave, 56th–57th', 'b-dorchester-5600', 41.79214, -87.59169, 'CDOT Electrical Crew 3', 3, 'lights', '{"lights":3}'::jsonb, '2024-02-29', '2024-06-13', '2024-06-24', 6000, 9700, 1.6, 2, false, null),
  ('rh-2024-064', 'road', 'S Blackstone Ave, 58th–59th', 'seg-blackstone-5800', 41.78845, -87.59035, 'CDOT Paving Crew 9', 5350, 'sq yd', '{"overlay":5350,"markings":2,"ada":4}'::jsonb, '2024-02-11', '2024-05-31', '2024-06-26', 240300, 264200, 4.7, 6, false, null),
  ('rh-2024-065', 'trees', 'S Ingleside Ave, 61st–62nd', 'seg-ingleside-6100', 41.7831, -87.60266, 'Streets & San Forestry Crew 8', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2024-05-24', '2024-06-25', '2024-07-01', 1800, 2500, 1.3, 2, false, null),
  ('rh-2024-066', 'road', 'E 59th St, Ellis–Greenwood', 'seg-59-ellis', 41.78774, -87.60027, 'CDOT Pothole Crew 14', 2450, 'sq yd', '{"overlay":2450,"markings":1,"ada":2}'::jsonb, '2024-04-27', '2024-06-04', '2024-07-03', 124300, 147500, 1.7, 3, false, null),
  ('rh-2024-067', 'trees', 'S Harper Ave, 53rd–54th', 'seg-harper-5300', 41.79778, -87.58877, 'Streets & San Forestry Crew 4', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2024-05-05', '2024-06-28', '2024-07-03', 3300, 2900, 0.7, 1, false, null),
  ('rh-2024-068', 'road', 'S Dorchester Ave, 54th–55th', 'seg-dorchester-5400', 41.79629, -87.59174, 'CDOT Pothole Crew 14', 1950, 'sq yd', '{"overlay":1950,"markings":1}'::jsonb, '2024-03-18', '2024-06-10', '2024-07-04', 111000, 121000, 2.4, 3, false, null),
  ('rh-2024-069', 'road', 'E 63rd St, Ingleside–Ellis', 'seg-63-ingleside', 41.78085, -87.6018, 'CDOT Paving Crew 5', 71, 'sq yd', '{"patch":1}'::jsonb, '2024-06-09', '2024-07-03', '2024-07-05', 1900, 2400, 0.7, 1, false, null),
  ('rh-2024-070', 'road', 'E 51st St, Kenwood–Dorchester', 'seg-51-kenwood', 41.80273, -87.59255, 'CDOT Pothole Crew 21', 51, 'sq yd', '{"patch":1}'::jsonb, '2024-06-06', '2024-07-05', '2024-07-09', 1900, 2200, 0.8, 1, false, null),
  ('rh-2024-071', 'trees', 'S Dorchester Ave, 54th–55th', 'seg-dorchester-5400', 41.79563, -87.59143, 'Streets & San Forestry Crew 8', 12, 'trees', '{"removals":5,"plantings":7}'::jsonb, '2024-06-17', '2024-07-01', '2024-07-10', 10400, 17300, 2.4, 3, false, null),
  ('rh-2024-072', 'streetlights', 'S Dorchester Ave, 56th–57th', 'b-dorchester-5600', 41.79257, -87.59157, 'CDOT Electrical Crew 3', 8, 'lights', '{"lights":8,"poles":3}'::jsonb, '2024-06-15', '2024-06-24', '2024-07-11', 16300, 26900, 1.8, 3, true, '2024-07-12'),
  ('rh-2024-073', 'road', 'E 57th St, Blackstone–Harper', 'seg-57-blackstone', 41.79151, -87.58941, 'CDOT Pothole Crew 21', 2900, 'sq yd', '{"overlay":2900,"markings":1}'::jsonb, '2024-05-09', '2024-06-12', '2024-07-11', 86200, 145700, 3.1, 4, false, null),
  ('rh-2024-074', 'road', 'E 53rd St, Blackstone–Harper', 'seg-53-blackstone', 41.79835, -87.58953, 'CDOT Pothole Crew 21', 75, 'sq yd', '{"patch":2}'::jsonb, '2024-05-20', '2024-07-10', '2024-07-12', 2300, 2800, 0.9, 1, false, null),
  ('rh-2024-075', 'road', 'S Greenwood Ave, 58th–59th', 'seg-greenwood-5800', 41.7885, -87.59954, 'CDOT Pothole Crew 14', 107, 'sq yd', '{"patch":2}'::jsonb, '2024-04-21', '2024-07-10', '2024-07-12', 5200, 4000, 2.8, 2, false, null),
  ('rh-2024-076', 'road', 'S Harper Ave, 58th–59th', 'seg-harper-5800', 41.78902, -87.58889, 'CDOT Paving Crew 2', 58, 'sq yd', '{"patch":1}'::jsonb, '2024-04-06', '2024-07-16', '2024-07-16', 1300, 2100, 0.7, 1, false, null),
  ('rh-2024-077', 'streetlights', 'E 53rd St, Harper–Lake Park', 'b-53rd-1500', 41.79965, -87.58807, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2}'::jsonb, '2024-03-23', '2024-07-11', '2024-07-19', 6000, 7100, 1.2, 1, false, null),
  ('rh-2024-078', 'road', 'S Kenwood Ave, 61st–62nd', 'seg-kenwood-6100', 41.78357, -87.59334, 'CDOT Paving Crew 2', 115, 'sq yd', '{"patch":2}'::jsonb, '2024-05-20', '2024-07-25', '2024-07-26', 6400, 5400, 0.6, 1, true, '2024-08-03'),
  ('rh-2024-079', 'sidewalks', 'S Dorchester Ave, 52nd–53rd', 'seg-dorchester-5200', 41.79949, -87.5916, 'CDOT Sidewalk Crew 6', 875, 'sq ft', '{"sidewalk":175,"ada":2}'::jsonb, '2024-05-05', '2024-07-12', '2024-07-29', 13800, 15200, 1.9, 3, false, null),
  ('rh-2024-080', 'sidewalks', 'E 53rd St, Blackstone–Harper', 'seg-53-blackstone', 41.79865, -87.58954, 'CDOT Sidewalk Crew 1', 2850, 'sq ft', '{"sidewalk":2150,"ada":2}'::jsonb, '2024-05-08', '2024-07-11', '2024-07-31', 60300, 48500, 3.5, 6, false, null),
  ('rh-2024-081', 'streetlights', 'S Dorchester Ave, 51st–52nd', 'seg-dorchester-5100', 41.80138, -87.59164, 'CDOT Electrical Crew 7', 1, 'lights', '{"lights":1}'::jsonb, '2024-05-13', '2024-07-15', '2024-08-01', 2900, 3300, 0.9, 1, false, null),
  ('rh-2024-082', 'road', 'S Kimbark Ave, 58th–59th', 'seg-kimbark-5800', 41.78834, -87.59467, 'CDOT Pothole Crew 14', 42, 'sq yd', '{"patch":1}'::jsonb, '2024-05-07', '2024-07-31', '2024-08-02', 1800, 2000, 1.2, 1, true, '2024-08-06'),
  ('rh-2024-083', 'road', 'S Drexel Ave, 54th–55th', 'seg-drexel-5400', 41.79578, -87.60393, 'CDOT Pothole Crew 21', 140, 'sq yd', '{"patch":2}'::jsonb, '2024-07-11', '2024-08-08', '2024-08-09', 6700, 6000, 1.6, 2, false, null),
  ('rh-2024-084', 'road', 'S Blackstone Ave, 56th–57th', 'b-blackstone-5600', 41.79235, -87.59008, 'CDOT Paving Crew 2', 62, 'sq yd', '{"patch":1}'::jsonb, '2024-06-26', '2024-08-13', '2024-08-16', 2400, 2800, 1.4, 1, true, '2024-08-19'),
  ('rh-2024-085', 'road', 'S Dorchester Ave, 57th–58th', 'seg-dorchester-5700', 41.79075, -87.59172, 'CDOT Paving Crew 2', 129, 'sq yd', '{"patch":2}'::jsonb, '2024-05-24', '2024-08-15', '2024-08-16', 3500, 4600, 0.7, 1, true, '2024-08-27'),
  ('rh-2024-086', 'streetlights', 'S Kimbark Ave, 53rd–54th', 'seg-kimbark-5300', 41.79804, -87.59481, 'CDOT Electrical Crew 3', 3, 'lights', '{"lights":3}'::jsonb, '2024-04-27', '2024-08-15', '2024-08-20', 8400, 11300, 2.4, 2, false, null),
  ('rh-2024-087', 'streetlights', 'S Dorchester Ave, 54th–55th', 'seg-dorchester-5400', 41.79565, -87.59174, 'CDOT Electrical Crew 11', 3, 'lights', '{"lights":3}'::jsonb, '2024-05-16', '2024-08-13', '2024-08-21', 8500, 10900, 0.8, 1, false, null),
  ('rh-2024-088', 'road', 'S Blackstone Ave, 61st–62nd', 'seg-blackstone-6100', 41.78317, -87.59032, 'CDOT Paving Crew 5', 84, 'sq yd', '{"patch":2}'::jsonb, '2024-07-08', '2024-08-20', '2024-08-22', 2600, 3700, 1.3, 1, false, null),
  ('rh-2024-089', 'streetlights', 'S University Ave, 56th–57th', 'seg-university-5600', 41.79236, -87.59792, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2}'::jsonb, '2024-07-25', '2024-08-06', '2024-08-23', 4600, 7500, 2.3, 2, true, '2024-08-25'),
  ('rh-2024-090', 'road', 'E 57th St, Kimbark–Kenwood', 'seg-57-kimbark', 41.79147, -87.5941, 'CDOT Paving Crew 2', 1550, 'sq yd', '{"overlay":1550,"markings":1}'::jsonb, '2024-06-11', '2024-07-30', '2024-08-30', 77100, 102800, 1.1, 2, false, null),
  ('rh-2024-091', 'road', 'S Blackstone Ave, 57th–58th', 'seg-blackstone-5700', 41.79048, -87.59027, 'CDOT Paving Crew 5', 64, 'sq yd', '{"patch":2}'::jsonb, '2024-08-14', '2024-09-02', '2024-09-05', 2400, 2600, 1.3, 1, true, '2024-09-07'),
  ('rh-2024-092', 'streetlights', 'S Harper Ave, 57th–58th', 'seg-harper-5700', 41.79047, -87.58893, 'CDOT Electrical Crew 11', 2, 'lights', '{"lights":2,"poles":1}'::jsonb, '2024-07-22', '2024-08-23', '2024-09-06', 7700, 9100, 1.4, 2, false, null),
  ('rh-2024-093', 'road', 'S Kimbark Ave, 57th–58th', 'seg-kimbark-5700', 41.7904, -87.59465, 'CDOT Paving Crew 5', 44, 'sq yd', '{"patch":1}'::jsonb, '2024-06-11', '2024-09-09', '2024-09-09', 2100, 1900, 0.6, 1, false, null),
  ('rh-2024-094', 'sidewalks', 'S Dorchester Ave, 56th–57th', 'b-dorchester-5600', 41.79254, -87.59177, 'CDOT Sidewalk Crew 1', 200, 'sq ft', '{"sidewalk":200}'::jsonb, '2024-08-04', '2024-09-05', '2024-09-16', 2700, 3100, 1.1, 1, false, null),
  ('rh-2024-095', 'road', 'S Blackstone Ave, 62nd–63rd', 'seg-blackstone-6200', 41.78131, -87.59012, 'CDOT Pothole Crew 14', 128, 'sq yd', '{"patch":3}'::jsonb, '2024-08-22', '2024-09-19', '2024-09-20', 3700, 5000, 2.2, 2, true, '2024-10-01'),
  ('rh-2024-096', 'trees', 'S Ellis Ave, 62nd–63rd', 'seg-ellis-6200', 41.78138, -87.60149, 'Streets & San Forestry Crew 8', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2024-05-06', '2024-09-11', '2024-09-20', 6000, 7900, 1.2, 2, false, null),
  ('rh-2024-097', 'sidewalks', 'S Kimbark Ave, 55th–56th', 'seg-kimbark-5500', 41.79416, -87.59495, 'CDOT Sidewalk Crew 6', 1175, 'sq ft', '{"sidewalk":825,"ada":1}'::jsonb, '2024-06-16', '2024-09-03', '2024-09-20', 21700, 24100, 1.4, 2, false, null),
  ('rh-2024-098', 'road', 'S Ellis Ave, 51st–52nd', 'seg-ellis-5100', 41.80153, -87.6013, 'CDOT Paving Crew 5', 2550, 'sq yd', '{"overlay":2550,"markings":1,"ada":2}'::jsonb, '2024-06-11', '2024-09-06', '2024-10-01', 112800, 131800, 2.5, 3, false, null),
  ('rh-2024-099', 'road', 'E 59th St, Woodlawn–Kimbark', 'seg-59-woodlawn', 41.78746, -87.5956, 'CDOT Paving Crew 9', 3350, 'sq yd', '{"overlay":3350,"markings":2}'::jsonb, '2024-05-26', '2024-09-12', '2024-10-02', 179200, 210200, 3.5, 5, false, null),
  ('rh-2024-100', 'road', 'S Kimbark Ave, 55th–56th', 'seg-kimbark-5500', 41.79408, -87.59497, 'CDOT Pothole Crew 21', 5900, 'sq yd', '{"overlay":5900,"markings":3,"ada":6}'::jsonb, '2024-07-10', '2024-09-04', '2024-10-03', 173600, 266400, 6.6, 8, false, null),
  ('rh-2024-101', 'sidewalks', 'S Ingleside Ave, 53rd–54th', 'seg-ingleside-5300', 41.79779, -87.60285, 'CDOT Sidewalk Crew 1', 1175, 'sq ft', '{"sidewalk":1175}'::jsonb, '2024-08-12', '2024-09-30', '2024-10-08', 12800, 20200, 1.1, 2, false, null),
  ('rh-2024-102', 'trees', 'S Cornell Ave, 54th–55th', 'seg-cornell-5400', 41.79572, -87.58379, 'Streets & San Forestry Crew 8', 1, 'trees', '{"plantings":1}'::jsonb, '2024-09-30', '2024-10-07', '2024-10-11', 900, 1500, 0.8, 1, false, null),
  ('rh-2024-103', 'streetlights', 'S Greenwood Ave, 52nd–53rd', 'seg-greenwood-5200', 41.79996, -87.59962, 'CDOT Electrical Crew 11', 1, 'lights', '{"lights":1}'::jsonb, '2024-07-25', '2024-10-04', '2024-10-14', 5400, 4300, 1.3, 1, false, null),
  ('rh-2024-104', 'streetlights', 'S Blackstone Ave, 56th–57th', 'b-blackstone-5600', 41.79218, -87.59013, 'CDOT Electrical Crew 11', 8, 'lights', '{"lights":8}'::jsonb, '2024-06-27', '2024-09-26', '2024-10-15', 38300, 30600, 2.4, 3, false, null),
  ('rh-2024-105', 'road', 'E 59th St, Ellis–University', 'b-59th-ellis-university', 41.78796, -87.59966, 'CDOT Paving Crew 9', 157, 'sq yd', '{"patch":3}'::jsonb, '2024-07-19', '2024-10-11', '2024-10-16', 10000, 7200, 1.6, 2, false, null),
  ('rh-2024-106', 'road', 'S University Ave, 59th–60th', 'b-university-5900', 41.78717, -87.59815, 'CDOT Pothole Crew 14', 36, 'sq yd', '{"patch":1}'::jsonb, '2024-07-29', '2024-10-17', '2024-10-17', 900, 1600, 0.6, 1, false, null),
  ('rh-2024-107', 'road', 'E 63rd St, Kimbark–Kenwood', 'seg-63-kimbark', 41.78033, -87.59403, 'CDOT Paving Crew 5', 2750, 'sq yd', '{"overlay":2750,"markings":1,"ada":2}'::jsonb, '2024-06-29', '2024-09-27', '2024-10-18', 94100, 156400, 2.4, 3, false, null),
  ('rh-2024-108', 'trees', 'S Harper Ave, 51st–52nd', 'seg-harper-5100', 41.80128, -87.58862, 'Streets & San Forestry Crew 8', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2024-09-05', '2024-10-18', '2024-10-22', 3100, 2300, 1.3, 2, false, null),
  ('rh-2024-109', 'streetlights', 'S Stony Island Ave, 62nd–63rd', 'seg-stony-island-6200', 41.78133, -87.58664, 'CDOT Electrical Crew 3', 8, 'lights', '{"lights":8}'::jsonb, '2024-07-13', '2024-10-17', '2024-10-22', 20800, 29700, 1.9, 3, true, '2024-10-29'),
  ('rh-2024-110', 'streetlights', 'S University Ave, 60th–61st', 'seg-university-6000', 41.78478, -87.59811, 'CDOT Electrical Crew 3', 4, 'lights', '{"lights":4,"poles":1}'::jsonb, '2024-08-16', '2024-10-07', '2024-10-23', 11100, 12100, 1.2, 2, false, null),
  ('rh-2024-111', 'road', 'S Harper Ave, 53rd–54th', 'seg-harper-5300', 41.79786, -87.58879, 'CDOT Pothole Crew 21', 4450, 'sq yd', '{"overlay":4450,"markings":2,"ada":4}'::jsonb, '2024-09-14', '2024-10-01', '2024-10-24', 394200, 304900, 5.4, 6, true, '2024-10-25'),
  ('rh-2024-112', 'trees', 'S Kimbark Ave, 61st–62nd', 'seg-kimbark-6100', 41.78352, -87.59491, 'Streets & San Forestry Crew 8', 12, 'trees', '{"removals":5,"plantings":7}'::jsonb, '2024-08-02', '2024-10-22', '2024-10-24', 11800, 14700, 1.7, 3, false, null),
  ('rh-2024-113', 'streetlights', 'S Harper Ave, 52nd–53rd', 'seg-harper-5200', 41.79967, -87.58899, 'CDOT Electrical Crew 7', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2024-10-09', '2024-10-14', '2024-10-25', 35100, 42100, 2.3, 3, false, null),
  ('rh-2024-114', 'streetlights', 'S University Ave, 60th–61st', 'seg-university-6000', 41.7848, -87.59802, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2}'::jsonb, '2024-08-09', '2024-10-09', '2024-10-25', 7800, 8700, 1.2, 2, false, null),
  ('rh-2024-115', 'road', 'S Dorchester Ave, 54th–55th', 'seg-dorchester-5400', 41.79611, -87.59149, 'CDOT Paving Crew 2', 113, 'sq yd', '{"patch":2}'::jsonb, '2024-10-06', '2024-10-28', '2024-10-29', 3500, 5300, 2.2, 2, false, null),
  ('rh-2024-116', 'sidewalks', 'S Woodlawn Ave, 55th–56th', 'seg-woodlawn-5500', 41.79445, -87.59653, 'CDOT Sidewalk Crew 1', 375, 'sq ft', '{"sidewalk":375}'::jsonb, '2024-09-26', '2024-10-09', '2024-10-29', 3900, 6400, 1.3, 2, false, null),
  ('rh-2024-117', 'sidewalks', 'E 55th St, University–Woodlawn', 'seg-55-university', 41.7949, -87.59706, 'CDOT Sidewalk Crew 6', 1050, 'sq ft', '{"sidewalk":1050}'::jsonb, '2024-09-28', '2024-10-25', '2024-11-04', 12100, 19400, 4, 3, false, null),
  ('rh-2024-118', 'road', 'S Ingleside Ave, 57th–58th', 'seg-ingleside-5700', 41.79031, -87.60259, 'CDOT Paving Crew 2', 41, 'sq yd', '{"patch":1}'::jsonb, '2024-08-29', '2024-11-01', '2024-11-05', 1300, 1800, 1.4, 1, true, '2024-11-10'),
  ('rh-2024-119', 'road', 'S Cottage Grove Ave, 53rd–54th', 'seg-cottage-grove-5300', 41.79821, -87.60671, 'CDOT Pothole Crew 21', 1350, 'sq yd', '{"overlay":1350,"markings":1}'::jsonb, '2024-08-25', '2024-10-17', '2024-11-11', 91600, 83100, 2.1, 3, false, null),
  ('rh-2024-120', 'road', 'E 63rd St, Dorchester–Blackstone', 'seg-63-dorchester', 41.78071, -87.59074, 'CDOT Paving Crew 9', 6850, 'sq yd', '{"overlay":6850,"markings":3,"ada":6}'::jsonb, '2024-08-20', '2024-10-24', '2024-11-12', 270400, 438800, 12.4, 9, true, '2024-11-16'),
  ('rh-2024-121', 'road', 'S Dorchester Ave, 54th–55th', 'seg-dorchester-5400', 41.79583, -87.59153, 'CDOT Pothole Crew 21', 220, 'sq yd', '{"patch":3}'::jsonb, '2024-09-03', '2024-11-12', '2024-11-13', 6700, 10100, 1.5, 2, false, null),
  ('rh-2024-122', 'road', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.79973, -87.59809, 'CDOT Pothole Crew 14', 2200, 'sq yd', '{"overlay":2200,"markings":1,"ada":2}'::jsonb, '2024-08-05', '2024-10-15', '2024-11-14', 72900, 109700, 2.1, 3, true, '2024-11-17'),
  ('rh-2024-123', 'trees', 'S Kimbark Ave, 52nd–53rd', 'seg-kimbark-5200', 41.79943, -87.59488, 'Streets & San Forestry Crew 4', 8, 'trees', '{"removals":3,"plantings":5}'::jsonb, '2024-09-06', '2024-11-08', '2024-11-15', 6600, 11400, 2.6, 2, false, null),
  ('rh-2024-124', 'sidewalks', 'S Blackstone Ave, 59th–60th', 'seg-blackstone-5900', 41.78723, -87.59025, 'CDOT Sidewalk Crew 1', 1375, 'sq ft', '{"sidewalk":675,"ada":2}'::jsonb, '2024-11-01', '2024-11-06', '2024-11-18', 23600, 26700, 5.3, 4, false, null),
  ('rh-2024-125', 'streetlights', 'S Cornell Ave, 52nd–53rd', 'seg-cornell-5200', 41.79997, -87.58362, 'CDOT Electrical Crew 11', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2024-10-04', '2024-11-07', '2024-11-18', 33200, 41500, 5.1, 4, true, '2024-11-29'),
  ('rh-2024-126', 'road', 'S Woodlawn Ave, 58th–59th', 'b-woodlawn-5800', 41.78896, -87.59648, 'CDOT Paving Crew 9', 45, 'sq yd', '{"patch":1}'::jsonb, '2024-09-05', '2024-11-18', '2024-11-19', 1300, 2000, 0.7, 1, false, null),
  ('rh-2024-127', 'road', 'S Cornell Ave, 52nd–53rd', 'seg-cornell-5200', 41.79946, -87.58388, 'CDOT Paving Crew 9', 114, 'sq yd', '{"patch":2}'::jsonb, '2024-10-14', '2024-11-20', '2024-11-22', 4300, 3700, 2.8, 2, true, '2024-12-02'),
  ('rh-2024-128', 'trees', 'S Dorchester Ave, 56th–57th', 'b-dorchester-5600', 41.7921, -87.59165, 'Streets & San Forestry Crew 4', 1, 'trees', '{"plantings":1}'::jsonb, '2024-06-20', '2024-11-15', '2024-11-27', 700, 1100, 2.7, 2, false, null),
  ('rh-2024-129', 'streetlights', 'S Cornell Ave, 54th–55th', 'seg-cornell-5400', 41.79611, -87.58385, 'CDOT Electrical Crew 7', 8, 'lights', '{"lights":8}'::jsonb, '2024-09-11', '2024-11-22', '2024-12-02', 24300, 28100, 1.3, 2, false, null),
  ('rh-2024-130', 'trees', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79044, -87.58639, 'Streets & San Forestry Crew 4', 1, 'trees', '{"plantings":1}'::jsonb, '2024-10-15', '2024-12-04', '2024-12-09', 1200, 1400, 0.9, 1, false, null),
  ('rh-2024-131', 'streetlights', 'S Cornell Ave, 53rd–54th', 'seg-cornell-5300', 41.79819, -87.58375, 'CDOT Electrical Crew 11', 2, 'lights', '{"lights":2,"poles":1}'::jsonb, '2024-10-12', '2024-12-05', '2024-12-11', 10500, 7700, 0.7, 1, true, '2024-12-12'),
  ('rh-2024-132', 'streetlights', 'E 59th St, Ellis–University', 'b-59th-ellis-university', 41.78788, -87.59973, 'CDOT Electrical Crew 11', 8, 'lights', '{"lights":8}'::jsonb, '2024-11-06', '2024-11-29', '2024-12-13', 19700, 28200, 1.8, 2, false, null),
  ('rh-2024-133', 'road', 'S Harper Ave, 58th–59th', 'seg-harper-5800', 41.78855, -87.58884, 'CDOT Paving Crew 5', 57, 'sq yd', '{"patch":1}'::jsonb, '2024-10-16', '2024-12-16', '2024-12-17', 1900, 3000, 0.6, 1, false, null),
  ('rh-2024-134', 'streetlights', 'S Dorchester Ave, 61st–62nd', 'seg-dorchester-6100', 41.78309, -87.59162, 'CDOT Electrical Crew 7', 1, 'lights', '{"lights":1,"poles":1}'::jsonb, '2024-09-23', '2024-12-13', '2024-12-24', 4600, 3900, 1.2, 1, false, null),
  ('rh-2024-135', 'trees', 'S Ellis Ave, 61st–62nd', 'seg-ellis-6100', 41.78366, -87.60126, 'Streets & San Forestry Crew 8', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2024-12-07', '2024-12-26', '2024-12-30', 3200, 3500, 0.6, 1, true, '2025-01-11'),
  ('rh-2025-136', 'road', 'E 53rd St, Drexel–Ingleside', 'seg-53-drexel', 41.79911, -87.60328, 'CDOT Paving Crew 5', 120, 'sq yd', '{"patch":3}'::jsonb, '2024-11-14', '2025-01-02', '2025-01-06', 4200, 6100, 1.2, 2, false, null),
  ('rh-2025-137', 'streetlights', 'S Cottage Grove Ave, 57th–58th', 'seg-cottage-grove-5700', 41.79048, -87.60679, 'CDOT Electrical Crew 11', 1, 'lights', '{"lights":1}'::jsonb, '2024-09-22', '2025-01-01', '2025-01-09', 3600, 4800, 0.7, 1, false, null),
  ('rh-2025-138', 'streetlights', 'S Ellis Ave, 52nd–53rd', 'seg-ellis-5200', 41.7996, -87.60136, 'CDOT Electrical Crew 7', 3, 'lights', '{"lights":3}'::jsonb, '2024-09-14', '2024-12-25', '2025-01-09', 8700, 11200, 1.3, 2, true, '2025-01-19'),
  ('rh-2025-139', 'road', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79027, -87.58636, 'CDOT Pothole Crew 14', 113, 'sq yd', '{"patch":3}'::jsonb, '2024-11-16', '2025-01-07', '2025-01-10', 6800, 5200, 2.7, 3, true, '2025-01-12'),
  ('rh-2025-140', 'trees', 'S Woodlawn Ave, 53rd–54th', 'seg-woodlawn-5300', 41.79818, -87.59658, 'Streets & San Forestry Crew 4', 1, 'trees', '{"plantings":1}'::jsonb, '2024-10-13', '2025-01-09', '2025-01-10', 900, 1300, 0.6, 1, false, null),
  ('rh-2025-141', 'streetlights', 'S Kenwood Ave, 54th–55th', 'seg-kenwood-5400', 41.79617, -87.59318, 'CDOT Electrical Crew 3', 6, 'lights', '{"lights":6}'::jsonb, '2024-09-19', '2025-01-02', '2025-01-13', 15500, 24100, 4, 3, false, null),
  ('rh-2025-142', 'trees', 'E 59th St, Cottage Grove–Drexel', 'seg-59-cottage-grove', 41.78747, -87.60549, 'Streets & San Forestry Crew 4', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2024-10-16', '2025-01-06', '2025-01-17', 2600, 2100, 1.2, 1, false, null),
  ('rh-2025-143', 'streetlights', 'S Harper Ave, 53rd–54th', 'seg-harper-5300', 41.79822, -87.58895, 'CDOT Electrical Crew 11', 3, 'lights', '{"lights":3,"poles":1}'::jsonb, '2024-10-08', '2025-01-16', '2025-01-27', 8700, 10200, 1.3, 2, false, null),
  ('rh-2025-144', 'road', 'S Ingleside Ave, 54th–55th', 'seg-ingleside-5400', 41.79593, -87.60251, 'CDOT Pothole Crew 14', 54, 'sq yd', '{"patch":1}'::jsonb, '2024-12-20', '2025-01-22', '2025-01-27', 3400, 2800, 1.4, 1, true, '2025-01-30'),
  ('rh-2025-145', 'streetlights', 'S Ingleside Ave, 53rd–54th', 'seg-ingleside-5300', 41.79749, -87.60274, 'CDOT Electrical Crew 11', 1, 'lights', '{"lights":1}'::jsonb, '2024-12-13', '2025-01-24', '2025-02-05', 2800, 4100, 0.8, 1, false, null),
  ('rh-2025-146', 'streetlights', 'S Ellis Ave, 55th–56th', 'b-ellis-5500', 41.79393, -87.60123, 'CDOT Electrical Crew 3', 1, 'lights', '{"lights":1,"poles":1}'::jsonb, '2024-11-01', '2025-01-23', '2025-02-07', 5100, 4000, 0.9, 1, false, null),
  ('rh-2025-147', 'streetlights', 'E 55th St, Ellis–Woodlawn', 'b-55th-ellis-woodlawn', 41.79485, -87.59854, 'CDOT Electrical Crew 7', 6, 'lights', '{"lights":6}'::jsonb, '2024-11-27', '2025-01-22', '2025-02-10', 12600, 17500, 1.6, 2, false, null),
  ('rh-2025-148', 'streetlights', 'E 63rd St, Kenwood–Dorchester', 'seg-63-kenwood', 41.78084, -87.59223, 'CDOT Electrical Crew 7', 1, 'lights', '{"lights":1}'::jsonb, '2024-11-07', '2025-02-04', '2025-02-10', 2000, 3000, 0.7, 1, true, '2025-02-19'),
  ('rh-2025-149', 'road', 'S Ellis Ave, 57th–58th', 'seg-ellis-5700', 41.79092, -87.60129, 'CDOT Pothole Crew 21', 138, 'sq yd', '{"patch":2}'::jsonb, '2024-12-13', '2025-02-07', '2025-02-10', 9000, 6900, 1.7, 2, true, '2025-02-22'),
  ('rh-2025-150', 'road', 'S Dorchester Ave, 56th–57th', 'b-dorchester-5600', 41.79241, -87.59159, 'CDOT Pothole Crew 14', 34, 'sq yd', '{"patch":1}'::jsonb, '2024-11-25', '2025-02-10', '2025-02-11', 1600, 1900, 1.5, 2, false, null),
  ('rh-2025-151', 'road', 'S Cornell Ave, 54th–55th', 'seg-cornell-5400', 41.79573, -87.58383, 'CDOT Pothole Crew 14', 37, 'sq yd', '{"patch":1}'::jsonb, '2024-12-23', '2025-02-07', '2025-02-11', 1300, 1700, 0.8, 1, false, null),
  ('rh-2025-152', 'streetlights', 'S Blackstone Ave, 57th–58th', 'seg-blackstone-5700', 41.79095, -87.59017, 'CDOT Electrical Crew 7', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2024-10-26', '2025-02-04', '2025-02-12', 29100, 40300, 4.1, 3, false, null),
  ('rh-2025-153', 'road', 'S Kenwood Ave, 53rd–54th', 'seg-kenwood-5300', 41.79772, -87.59309, 'CDOT Paving Crew 2', 50, 'sq yd', '{"patch":1}'::jsonb, '2024-12-15', '2025-02-10', '2025-02-13', 2000, 1800, 0.6, 1, true, '2025-02-22'),
  ('rh-2025-154', 'streetlights', 'S Stony Island Ave, 57th–58th', 'seg-stony-island-5700', 41.79016, -87.58633, 'CDOT Electrical Crew 11', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2024-11-11', '2025-01-28', '2025-02-14', 39200, 45700, 2.3, 3, false, null),
  ('rh-2025-155', 'road', 'S Woodlawn Ave, 53rd–54th', 'seg-woodlawn-5300', 41.79808, -87.59629, 'CDOT Paving Crew 9', 54, 'sq yd', '{"patch":1}'::jsonb, '2024-12-06', '2025-02-12', '2025-02-17', 3000, 2500, 0.8, 1, true, '2025-02-26'),
  ('rh-2025-156', 'road', 'S Kimbark Ave, 54th–55th', 'b-kimbark-5400', 41.79632, -87.59467, 'CDOT Paving Crew 2', 46, 'sq yd', '{"patch":1}'::jsonb, '2024-10-31', '2025-02-14', '2025-02-18', 3200, 2600, 1.5, 2, false, null),
  ('rh-2025-157', 'road', 'S Ellis Ave, 51st–52nd', 'seg-ellis-5100', 41.80169, -87.60128, 'CDOT Pothole Crew 14', 65, 'sq yd', '{"patch":1}'::jsonb, '2025-01-20', '2025-02-17', '2025-02-18', 2200, 2700, 1.2, 1, false, null),
  ('rh-2025-158', 'streetlights', 'E 55th St, Cottage Grove–Drexel', 'seg-55-cottage-grove', 41.79497, -87.60533, 'CDOT Electrical Crew 11', 2, 'lights', '{"lights":2,"poles":1}'::jsonb, '2025-01-20', '2025-02-11', '2025-02-19', 8500, 7100, 0.6, 1, false, null),
  ('rh-2025-159', 'trees', 'E 53rd St, Harper–Lake Park', 'b-53rd-1500', 41.79936, -87.58796, 'Streets & San Forestry Crew 8', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2024-11-08', '2025-02-24', '2025-02-26', 3300, 3800, 1.6, 2, false, null),
  ('rh-2025-160', 'streetlights', 'S Drexel Ave, 62nd–63rd', 'seg-drexel-6200', 41.7818, -87.60389, 'CDOT Electrical Crew 11', 6, 'lights', '{"lights":6}'::jsonb, '2024-11-09', '2025-02-26', '2025-02-28', 22400, 25200, 1.7, 2, false, null),
  ('rh-2025-161', 'streetlights', 'E 63rd St, Kimbark–Kenwood', 'seg-63-kimbark', 41.7802, -87.59403, 'CDOT Electrical Crew 3', 8, 'lights', '{"lights":8,"poles":3}'::jsonb, '2024-12-13', '2025-02-24', '2025-03-05', 17800, 27700, 4.2, 3, false, null),
  ('rh-2025-162', 'trees', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79462, -87.5876, 'Streets & San Forestry Crew 8', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2025-02-07', '2025-03-06', '2025-03-07', 3600, 2900, 2.3, 2, false, null),
  ('rh-2025-163', 'streetlights', 'S Blackstone Ave, 58th–59th', 'seg-blackstone-5800', 41.7884, -87.59031, 'CDOT Electrical Crew 7', 4, 'lights', '{"lights":4}'::jsonb, '2024-11-10', '2025-02-20', '2025-03-07', 20100, 15000, 2.5, 2, true, '2025-03-18'),
  ('rh-2025-164', 'trees', 'S Drexel Ave, 55th–56th', 'seg-drexel-5500', 41.79455, -87.60385, 'Streets & San Forestry Crew 4', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2024-12-03', '2025-02-25', '2025-03-07', 5200, 6200, 2.4, 3, false, null),
  ('rh-2025-165', 'streetlights', 'S Dorchester Ave, 51st–52nd', 'seg-dorchester-5100', 41.80138, -87.59162, 'CDOT Electrical Crew 7', 8, 'lights', '{"lights":8}'::jsonb, '2025-02-08', '2025-02-27', '2025-03-10', 22500, 29800, 1.8, 2, false, null),
  ('rh-2025-166', 'road', 'S Kenwood Ave, 55th–56th', 'seg-kenwood-5500', 41.79385, -87.59309, 'CDOT Pothole Crew 21', 3400, 'sq yd', '{"overlay":3400,"markings":2,"ada":4}'::jsonb, '2025-01-18', '2025-02-11', '2025-03-14', 264000, 211100, 3.4, 5, false, null),
  ('rh-2025-167', 'road', 'S Kimbark Ave, 60th–61st', 'seg-kimbark-6000', 41.78531, -87.59497, 'CDOT Pothole Crew 21', 109, 'sq yd', '{"patch":2}'::jsonb, '2025-01-19', '2025-03-12', '2025-03-17', 4000, 5000, 1.4, 2, true, '2025-03-20'),
  ('rh-2025-168', 'trees', 'E 53rd St, Blackstone–Harper', 'seg-53-blackstone', 41.79907, -87.58967, 'Streets & San Forestry Crew 8', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2025-01-13', '2025-03-20', '2025-03-26', 3600, 4000, 1.5, 2, false, null),
  ('rh-2025-169', 'trees', 'E 53rd St, Woodlawn–Kimbark', 'seg-53-woodlawn', 41.79843, -87.59553, 'Streets & San Forestry Crew 8', 1, 'trees', '{"plantings":1}'::jsonb, '2024-12-13', '2025-03-13', '2025-03-26', 1300, 1200, 1.2, 1, false, null),
  ('rh-2025-170', 'sidewalks', 'S Cottage Grove Ave, 52nd–53rd', 'seg-cottage-grove-5200', 41.7993, -87.6065, 'CDOT Sidewalk Crew 6', 175, 'sq ft', '{"sidewalk":175}'::jsonb, '2024-12-27', '2025-03-18', '2025-04-01', 4800, 3600, 2.5, 2, false, null),
  ('rh-2025-171', 'streetlights', 'S Drexel Ave, 62nd–63rd', 'seg-drexel-6200', 41.78122, -87.60416, 'CDOT Electrical Crew 7', 12, 'lights', '{"lights":12}'::jsonb, '2025-01-01', '2025-03-14', '2025-04-02', 59000, 47100, 4.9, 4, true, '2025-04-09'),
  ('rh-2025-172', 'trees', 'S Drexel Ave, 62nd–63rd', 'seg-drexel-6200', 41.78106, -87.604, 'Streets & San Forestry Crew 8', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2025-03-26', '2025-04-02', '2025-04-04', 9400, 7100, 2.7, 2, true, '2025-04-14'),
  ('rh-2025-173', 'road', 'S Kenwood Ave, 58th–59th', 'seg-kenwood-5800', 41.78844, -87.59328, 'CDOT Pothole Crew 21', 2850, 'sq yd', '{"overlay":2850,"markings":1}'::jsonb, '2025-02-09', '2025-03-14', '2025-04-04', 126500, 143400, 5.6, 4, false, null),
  ('rh-2025-174', 'road', 'S Cottage Grove Ave, 53rd–54th', 'seg-cottage-grove-5300', 41.79791, -87.6066, 'CDOT Pothole Crew 14', 6400, 'sq yd', '{"overlay":6400,"markings":3}'::jsonb, '2025-01-16', '2025-03-13', '2025-04-07', 476200, 385800, 6.5, 9, true, '2025-04-16'),
  ('rh-2025-175', 'streetlights', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.79963, -87.59792, 'CDOT Electrical Crew 7', 6, 'lights', '{"lights":6}'::jsonb, '2025-01-10', '2025-03-31', '2025-04-07', 17900, 19900, 2.6, 2, false, null),
  ('rh-2025-176', 'road', 'S Woodlawn Ave, 58th–59th', 'b-woodlawn-5800', 41.78876, -87.59643, 'CDOT Paving Crew 2', 83, 'sq yd', '{"patch":2}'::jsonb, '2025-03-23', '2025-04-07', '2025-04-08', 2500, 3100, 0.7, 1, false, null),
  ('rh-2025-177', 'road', 'S Woodlawn Ave, 61st–62nd', 'seg-woodlawn-6100', 41.78365, -87.59654, 'CDOT Pothole Crew 21', 3750, 'sq yd', '{"overlay":3750,"markings":2}'::jsonb, '2025-01-06', '2025-03-17', '2025-04-11', 244800, 216100, 3.8, 5, false, null),
  ('rh-2025-178', 'streetlights', 'S Woodlawn Ave, 56th–57th', 'seg-woodlawn-5600', 41.79267, -87.59627, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2}'::jsonb, '2025-01-16', '2025-04-11', '2025-04-28', 5800, 7200, 1.4, 2, true, '2025-04-29'),
  ('rh-2025-179', 'road', 'S Woodlawn Ave, 54th–55th', 'seg-woodlawn-5400', 41.79631, -87.59625, 'CDOT Paving Crew 2', 1250, 'sq yd', '{"overlay":1250,"markings":1,"ada":2}'::jsonb, '2025-01-04', '2025-04-14', '2025-04-29', 73100, 79800, 1.2, 2, false, null),
  ('rh-2025-180', 'sidewalks', 'S Woodlawn Ave, 55th–56th', 'seg-woodlawn-5500', 41.79453, -87.59632, 'CDOT Sidewalk Crew 6', 1075, 'sq ft', '{"sidewalk":1075}'::jsonb, '2025-01-09', '2025-04-16', '2025-04-30', 27300, 20700, 2.5, 3, true, '2025-05-01'),
  ('rh-2025-181', 'road', 'S Ellis Ave, 59th–60th', 'seg-ellis-5900', 41.78657, -87.60142, 'CDOT Paving Crew 2', 147, 'sq yd', '{"patch":2}'::jsonb, '2025-02-23', '2025-04-30', '2025-05-02', 5200, 6300, 1.8, 2, false, null),
  ('rh-2025-182', 'sidewalks', 'S Drexel Ave, 53rd–54th', 'seg-drexel-5300', 41.79781, -87.60384, 'CDOT Sidewalk Crew 6', 1550, 'sq ft', '{"sidewalk":150,"ada":4}'::jsonb, '2025-04-09', '2025-04-25', '2025-05-05', 19000, 23600, 2.4, 3, false, null),
  ('rh-2025-183', 'road', 'E 53rd St, Kimbark–Dorchester', 'b-53rd-kimbark-dorchester', 41.79981, -87.5932, 'CDOT Paving Crew 9', 98, 'sq yd', '{"patch":2}'::jsonb, '2025-04-07', '2025-05-01', '2025-05-06', 4900, 4200, 1.2, 1, false, null),
  ('rh-2025-184', 'road', 'E 59th St, Ellis–University', 'b-59th-ellis-university', 41.78781, -87.5997, 'CDOT Paving Crew 5', 35, 'sq yd', '{"patch":1}'::jsonb, '2025-04-20', '2025-05-02', '2025-05-06', 1900, 1500, 0.8, 1, true, '2025-05-15'),
  ('rh-2025-185', 'sidewalks', 'S Ellis Ave, 55th–56th', 'b-ellis-5500', 41.79455, -87.60115, 'CDOT Sidewalk Crew 6', 675, 'sq ft', '{"sidewalk":675}'::jsonb, '2025-04-09', '2025-05-05', '2025-05-09', 11700, 12800, 1.2, 2, true, '2025-05-17'),
  ('rh-2025-186', 'road', 'E 57th St, Kimbark–Kenwood', 'seg-57-kimbark', 41.79179, -87.59405, 'CDOT Pothole Crew 21', 59, 'sq yd', '{"patch":1}'::jsonb, '2025-02-23', '2025-05-12', '2025-05-15', 3000, 2600, 0.8, 1, false, null),
  ('rh-2025-187', 'sidewalks', 'S Kimbark Ave, 58th–59th', 'seg-kimbark-5800', 41.78889, -87.59486, 'CDOT Sidewalk Crew 6', 1025, 'sq ft', '{"sidewalk":325,"ada":2}'::jsonb, '2025-02-10', '2025-04-29', '2025-05-15', 17000, 19300, 2.4, 3, false, null),
  ('rh-2025-188', 'road', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79412, -87.58772, 'CDOT Paving Crew 9', 194, 'sq yd', '{"patch":3}'::jsonb, '2025-04-04', '2025-05-13', '2025-05-16', 6600, 8200, 2.3, 2, false, null),
  ('rh-2025-189', 'road', 'S Dorchester Ave, 55th–56th', 'seg-dorchester-5500', 41.79448, -87.59157, 'CDOT Paving Crew 5', 6050, 'sq yd', '{"overlay":6050,"markings":3,"ada":6}'::jsonb, '2025-03-06', '2025-04-24', '2025-05-16', 340500, 394500, 11, 12, false, null),
  ('rh-2025-190', 'trees', 'E 53rd St, Blackstone–Harper', 'seg-53-blackstone', 41.79835, -87.58941, 'Streets & San Forestry Crew 8', 8, 'trees', '{"removals":3,"plantings":5}'::jsonb, '2025-03-25', '2025-05-08', '2025-05-19', 7400, 9800, 1.3, 2, false, null),
  ('rh-2025-191', 'road', 'S Ellis Ave, 55th–56th', 'b-ellis-5500', 41.79407, -87.60132, 'CDOT Paving Crew 5', 34, 'sq yd', '{"patch":1}'::jsonb, '2025-02-27', '2025-05-20', '2025-05-20', 1300, 1600, 0.9, 1, false, null),
  ('rh-2025-192', 'road', 'E 53rd St, Woodlawn–Kimbark', 'seg-53-woodlawn', 41.7991, -87.59576, 'CDOT Pothole Crew 14', 68, 'sq yd', '{"patch":1}'::jsonb, '2025-02-20', '2025-05-23', '2025-05-26', 2400, 2700, 1.3, 1, false, null),
  ('rh-2025-193', 'trees', 'S Blackstone Ave, 53rd–54th', 'seg-blackstone-5300', 41.7981, -87.59005, 'Streets & San Forestry Crew 8', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2025-01-01', '2025-05-13', '2025-05-26', 4900, 4200, 1.7, 2, false, null),
  ('rh-2025-194', 'sidewalks', 'S Dorchester Ave, 54th–55th', 'seg-dorchester-5400', 41.79562, -87.59157, 'CDOT Sidewalk Crew 1', 1750, 'sq ft', '{"sidewalk":1750}'::jsonb, '2025-03-29', '2025-05-07', '2025-05-26', 27000, 29400, 5.1, 4, true, '2025-05-27'),
  ('rh-2025-195', 'streetlights', 'S Ellis Ave, 57th–58th', 'seg-ellis-5700', 41.7908, -87.60138, 'CDOT Electrical Crew 11', 2, 'lights', '{"lights":2,"poles":1}'::jsonb, '2025-04-24', '2025-05-19', '2025-05-28', 8400, 7300, 1.7, 2, false, null),
  ('rh-2025-196', 'road', 'S Kimbark Ave, 62nd–63rd', 'seg-kimbark-6200', 41.78118, -87.59467, 'CDOT Paving Crew 9', 70, 'sq yd', '{"patch":1}'::jsonb, '2025-03-22', '2025-05-26', '2025-05-29', 2200, 2800, 1.1, 1, false, null),
  ('rh-2025-197', 'trees', 'S Kimbark Ave, 54th–55th', 'b-kimbark-5400', 41.79707, -87.59481, 'Streets & San Forestry Crew 4', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2025-04-13', '2025-05-27', '2025-06-02', 2000, 2900, 2.8, 2, false, null),
  ('rh-2025-198', 'road', 'S Cottage Grove Ave, 56th–57th', 'seg-cottage-grove-5600', 41.79243, -87.60676, 'CDOT Paving Crew 5', 7200, 'sq yd', '{"overlay":7200,"markings":3,"ada":6}'::jsonb, '2025-03-25', '2025-05-14', '2025-06-02', 499200, 451100, 7.8, 10, true, '2025-06-11'),
  ('rh-2025-199', 'road', 'S Ingleside Ave, 62nd–63rd', 'seg-ingleside-6200', 41.78112, -87.6027, 'CDOT Pothole Crew 14', 108, 'sq yd', '{"patch":2}'::jsonb, '2025-05-05', '2025-06-02', '2025-06-02', 3800, 4400, 1.3, 1, false, null),
  ('rh-2025-200', 'road', 'S Harper Ave, 51st–52nd', 'seg-harper-5100', 41.80157, -87.58895, 'CDOT Pothole Crew 21', 2050, 'sq yd', '{"overlay":2050,"markings":1,"ada":2}'::jsonb, '2025-01-22', '2025-05-05', '2025-06-04', 75400, 97000, 1.9, 3, true, '2025-06-10'),
  ('rh-2025-201', 'streetlights', 'E 59th St, Blackstone–Harper', 'seg-59-blackstone', 41.78797, -87.58957, 'CDOT Electrical Crew 11', 2, 'lights', '{"lights":2}'::jsonb, '2025-03-26', '2025-05-19', '2025-06-05', 8400, 7500, 0.6, 1, false, null),
  ('rh-2025-202', 'streetlights', 'S Ellis Ave, 55th–56th', 'b-ellis-5500', 41.794, -87.60122, 'CDOT Electrical Crew 7', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2025-05-06', '2025-05-23', '2025-06-06', 45700, 38800, 2.8, 3, false, null),
  ('rh-2025-203', 'road', 'S Blackstone Ave, 62nd–63rd', 'seg-blackstone-6200', 41.78133, -87.59019, 'CDOT Pothole Crew 21', 4000, 'sq yd', '{"overlay":4000,"markings":2,"ada":4}'::jsonb, '2025-04-07', '2025-05-09', '2025-06-09', 260900, 205900, 5.3, 8, true, '2025-06-17'),
  ('rh-2025-204', 'road', 'S Stony Island Ave, 57th–58th', 'seg-stony-island-5700', 41.79093, -87.58655, 'CDOT Paving Crew 5', 5800, 'sq yd', '{"overlay":5800,"markings":3,"ada":6}'::jsonb, '2025-02-20', '2025-05-13', '2025-06-09', 199800, 300000, 6.3, 7, false, null),
  ('rh-2025-205', 'trees', 'S Kimbark Ave, 55th–56th', 'seg-kimbark-5500', 41.79447, -87.59487, 'Streets & San Forestry Crew 4', 12, 'trees', '{"removals":5,"plantings":7}'::jsonb, '2025-04-29', '2025-06-05', '2025-06-12', 19700, 16900, 2.8, 3, false, null),
  ('rh-2025-206', 'trees', 'S Kimbark Ave, 60th–61st', 'seg-kimbark-6000', 41.78533, -87.59467, 'Streets & San Forestry Crew 8', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2025-04-10', '2025-06-13', '2025-06-16', 5700, 6100, 1.5, 2, true, '2025-06-27'),
  ('rh-2025-207', 'streetlights', 'S University Ave, 53rd–54th', 'seg-university-5300', 41.79749, -87.59802, 'CDOT Electrical Crew 7', 12, 'lights', '{"lights":12}'::jsonb, '2025-03-25', '2025-06-11', '2025-06-17', 50200, 39200, 3, 4, false, null),
  ('rh-2025-208', 'road', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79441, -87.58759, 'CDOT Paving Crew 5', 40, 'sq yd', '{"patch":1}'::jsonb, '2025-03-01', '2025-06-17', '2025-06-20', 1400, 1700, 1.4, 1, false, null),
  ('rh-2025-209', 'road', 'S Kimbark Ave, 51st–52nd', 'seg-kimbark-5100', 41.80147, -87.5947, 'CDOT Pothole Crew 14', 7500, 'sq yd', '{"overlay":7500,"markings":3,"ada":6}'::jsonb, '2025-04-21', '2025-05-28', '2025-06-20', 282400, 383500, 6, 9, true, '2025-06-26'),
  ('rh-2025-210', 'road', 'S Drexel Ave, 54th–55th', 'seg-drexel-5400', 41.79587, -87.60398, 'CDOT Pothole Crew 21', 38, 'sq yd', '{"patch":1}'::jsonb, '2025-04-25', '2025-06-19', '2025-06-24', 1300, 1600, 0.8, 1, true, '2025-06-30'),
  ('rh-2025-211', 'road', 'S Woodlawn Ave, 53rd–54th', 'seg-woodlawn-5300', 41.79763, -87.5963, 'CDOT Paving Crew 5', 91, 'sq yd', '{"patch":2}'::jsonb, '2025-05-08', '2025-06-19', '2025-06-24', 3500, 3800, 1.1, 1, true, '2025-07-02'),
  ('rh-2025-212', 'road', 'E 53rd St, Blackstone–Harper', 'seg-53-blackstone', 41.79868, -87.58935, 'CDOT Paving Crew 9', 1250, 'sq yd', '{"overlay":1250,"markings":1,"ada":2}'::jsonb, '2025-03-01', '2025-06-09', '2025-07-07', 60700, 79900, 2.6, 2, true, '2025-07-18'),
  ('rh-2025-213', 'road', 'S Stony Island Ave, 57th–58th', 'seg-stony-island-5700', 41.79065, -87.58655, 'CDOT Paving Crew 5', 136, 'sq yd', '{"patch":3}'::jsonb, '2025-06-18', '2025-07-10', '2025-07-11', 3800, 5400, 2.2, 2, true, '2025-07-14'),
  ('rh-2025-214', 'road', 'S Ingleside Ave, 57th–58th', 'seg-ingleside-5700', 41.79069, -87.6028, 'CDOT Paving Crew 2', 1750, 'sq yd', '{"overlay":1750,"markings":1,"ada":2}'::jsonb, '2025-05-12', '2025-06-19', '2025-07-14', 82900, 89900, 2.7, 3, true, '2025-07-17'),
  ('rh-2025-215', 'road', 'S Drexel Ave, 54th–55th', 'seg-drexel-5400', 41.79596, -87.604, 'CDOT Paving Crew 9', 117, 'sq yd', '{"patch":3}'::jsonb, '2025-05-11', '2025-07-15', '2025-07-17', 6100, 5300, 1.7, 2, true, '2025-07-29'),
  ('rh-2025-216', 'road', 'S Kenwood Ave, 62nd–63rd', 'seg-kenwood-6200', 41.78132, -87.59333, 'CDOT Paving Crew 5', 9050, 'sq yd', '{"overlay":9050,"markings":4,"ada":8}'::jsonb, '2025-06-04', '2025-06-19', '2025-07-18', 631400, 502600, 7.4, 12, false, null),
  ('rh-2025-217', 'road', 'S Ellis Ave, 51st–52nd', 'seg-ellis-5100', 41.80177, -87.60147, 'CDOT Paving Crew 5', 143, 'sq yd', '{"patch":2}'::jsonb, '2025-06-09', '2025-07-18', '2025-07-23', 6000, 6500, 1.2, 2, false, null),
  ('rh-2025-218', 'streetlights', 'S Kenwood Ave, 52nd–53rd', 'seg-kenwood-5200', 41.79932, -87.59316, 'CDOT Electrical Crew 11', 1, 'lights', '{"lights":1}'::jsonb, '2025-05-31', '2025-07-14', '2025-07-23', 3700, 3200, 1.4, 2, true, '2025-07-31'),
  ('rh-2025-219', 'streetlights', 'E 51st St, Kenwood–Dorchester', 'seg-51-kenwood', 41.80234, -87.59224, 'CDOT Electrical Crew 3', 2, 'lights', '{"lights":2,"poles":1}'::jsonb, '2025-06-18', '2025-07-17', '2025-07-25', 6000, 6500, 0.8, 1, false, null),
  ('rh-2025-220', 'road', 'E 59th St, Blackstone–Harper', 'seg-59-blackstone', 41.7881, -87.58964, 'CDOT Paving Crew 5', 71, 'sq yd', '{"patch":1}'::jsonb, '2025-06-23', '2025-07-23', '2025-07-28', 2400, 2700, 1.1, 1, false, null),
  ('rh-2025-221', 'road', 'S University Ave, 62nd–63rd', 'seg-university-6200', 41.78181, -87.59789, 'CDOT Paving Crew 2', 107, 'sq yd', '{"patch":2}'::jsonb, '2025-05-06', '2025-07-29', '2025-07-31', 3500, 4400, 1.7, 2, true, '2025-08-06'),
  ('rh-2025-222', 'road', 'S Greenwood Ave, 53rd–54th', 'seg-greenwood-5300', 41.79804, -87.59944, 'CDOT Paving Crew 5', 8600, 'sq yd', '{"overlay":8600,"markings":4,"ada":8}'::jsonb, '2025-04-14', '2025-07-11', '2025-08-01', 543900, 449800, 7.2, 8, false, null),
  ('rh-2025-223', 'road', 'E 53rd St, Kimbark–Dorchester', 'b-53rd-kimbark-dorchester', 41.79964, -87.59336, 'CDOT Paving Crew 9', 55, 'sq yd', '{"patch":1}'::jsonb, '2025-07-06', '2025-08-01', '2025-08-04', 2900, 2700, 1.2, 1, false, null),
  ('rh-2025-224', 'streetlights', 'E 55th St, Ellis–Woodlawn', 'b-55th-ellis-woodlawn', 41.79483, -87.59853, 'CDOT Electrical Crew 3', 1, 'lights', '{"lights":1,"poles":1}'::jsonb, '2025-05-03', '2025-07-31', '2025-08-04', 3300, 3700, 1.6, 2, true, '2025-08-16'),
  ('rh-2025-225', 'road', 'S Woodlawn Ave, 52nd–53rd', 'seg-woodlawn-5200', 41.79984, -87.5962, 'CDOT Paving Crew 9', 5650, 'sq yd', '{"overlay":5650,"markings":3,"ada":6}'::jsonb, '2025-04-22', '2025-07-09', '2025-08-04', 318700, 363200, 5.3, 8, false, null),
  ('rh-2025-226', 'streetlights', 'S Stony Island Ave, 62nd–63rd', 'seg-stony-island-6200', 41.78148, -87.58649, 'CDOT Electrical Crew 11', 1, 'lights', '{"lights":1}'::jsonb, '2025-06-23', '2025-07-24', '2025-08-05', 3000, 4100, 0.9, 1, true, '2025-08-07'),
  ('rh-2025-227', 'sidewalks', 'S Ellis Ave, 52nd–53rd', 'seg-ellis-5200', 41.80001, -87.60113, 'CDOT Sidewalk Crew 1', 1625, 'sq ft', '{"sidewalk":1625}'::jsonb, '2025-07-12', '2025-07-29', '2025-08-08', 34200, 31300, 3, 4, false, null),
  ('rh-2025-228', 'road', 'S Kimbark Ave, 59th–60th', 'seg-kimbark-5900', 41.78712, -87.59469, 'CDOT Pothole Crew 14', 49, 'sq yd', '{"patch":1}'::jsonb, '2025-05-26', '2025-08-11', '2025-08-11', 1800, 1600, 0.6, 1, false, null),
  ('rh-2025-229', 'sidewalks', 'E 53rd St, Woodlawn–Kimbark', 'seg-53-woodlawn', 41.79846, -87.59547, 'CDOT Sidewalk Crew 6', 1975, 'sq ft', '{"sidewalk":1625,"ada":1}'::jsonb, '2025-05-10', '2025-08-07', '2025-08-14', 30000, 38000, 3.3, 3, false, null),
  ('rh-2025-230', 'sidewalks', 'S Kimbark Ave, 56th–57th', 'seg-kimbark-5600', 41.79244, -87.59467, 'CDOT Sidewalk Crew 1', 275, 'sq ft', '{"sidewalk":275}'::jsonb, '2025-05-06', '2025-08-01', '2025-08-15', 3500, 4800, 0.7, 1, false, null),
  ('rh-2025-231', 'streetlights', 'S Blackstone Ave, 56th–57th', 'b-blackstone-5600', 41.79256, -87.59024, 'CDOT Electrical Crew 11', 1, 'lights', '{"lights":1}'::jsonb, '2025-04-17', '2025-07-30', '2025-08-18', 3900, 4200, 0.7, 1, false, null),
  ('rh-2025-232', 'road', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79088, -87.58658, 'CDOT Pothole Crew 14', 63, 'sq yd', '{"patch":1}'::jsonb, '2025-06-05', '2025-08-18', '2025-08-19', 2100, 2400, 1.1, 1, true, '2025-08-24'),
  ('rh-2025-233', 'road', 'S Kimbark Ave, 56th–57th', 'seg-kimbark-5600', 41.79274, -87.59485, 'CDOT Paving Crew 2', 91, 'sq yd', '{"patch":2}'::jsonb, '2025-06-01', '2025-08-20', '2025-08-21', 2600, 3500, 0.7, 1, true, '2025-08-28'),
  ('rh-2025-234', 'road', 'S Drexel Ave, 54th–55th', 'seg-drexel-5400', 41.7963, -87.60392, 'CDOT Paving Crew 5', 48, 'sq yd', '{"patch":1}'::jsonb, '2025-06-15', '2025-08-19', '2025-08-22', 1800, 2000, 1.3, 1, false, null),
  ('rh-2025-235', 'streetlights', 'S Kenwood Ave, 62nd–63rd', 'seg-kenwood-6200', 41.78129, -87.59306, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2}'::jsonb, '2025-05-15', '2025-08-19', '2025-08-22', 5800, 7600, 2.3, 2, true, '2025-08-26'),
  ('rh-2025-236', 'sidewalks', 'S Blackstone Ave, 56th–57th', 'b-blackstone-5600', 41.79247, -87.59002, 'CDOT Sidewalk Crew 1', 800, 'sq ft', '{"sidewalk":800}'::jsonb, '2025-05-26', '2025-08-19', '2025-08-25', 13000, 13800, 1.6, 2, false, null),
  ('rh-2025-237', 'streetlights', 'S Drexel Ave, 57th–58th', 'seg-drexel-5700', 41.79022, -87.60405, 'CDOT Electrical Crew 11', 4, 'lights', '{"lights":4}'::jsonb, '2025-07-08', '2025-08-18', '2025-08-25', 15400, 12200, 2.7, 2, false, null),
  ('rh-2025-238', 'road', 'S Cottage Grove Ave, 55th–56th', 'seg-cottage-grove-5500', 41.79411, -87.60672, 'CDOT Pothole Crew 21', 68, 'sq yd', '{"patch":1}'::jsonb, '2025-05-12', '2025-08-26', '2025-08-27', 2500, 3100, 0.9, 1, true, '2025-09-05'),
  ('rh-2025-239', 'road', 'S Drexel Ave, 53rd–54th', 'seg-drexel-5300', 41.79776, -87.60395, 'CDOT Paving Crew 9', 6050, 'sq yd', '{"overlay":6050,"markings":3,"ada":6}'::jsonb, '2025-05-17', '2025-08-06', '2025-08-29', 268300, 318700, 8.4, 7, false, null),
  ('rh-2025-240', 'road', 'E 53rd St, Kimbark–Dorchester', 'b-53rd-kimbark-dorchester', 41.79985, -87.59329, 'CDOT Paving Crew 5', 64, 'sq yd', '{"patch":1}'::jsonb, '2025-07-21', '2025-08-27', '2025-09-01', 3000, 2500, 0.9, 1, false, null),
  ('rh-2025-241', 'sidewalks', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.79962, -87.59794, 'CDOT Sidewalk Crew 1', 975, 'sq ft', '{"sidewalk":275,"ada":2}'::jsonb, '2025-05-14', '2025-08-26', '2025-09-01', 15800, 18400, 2.1, 3, true, '2025-09-07'),
  ('rh-2025-242', 'streetlights', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79441, -87.58777, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2}'::jsonb, '2025-08-10', '2025-09-02', '2025-09-05', 7600, 7000, 1.1, 1, true, '2025-09-06'),
  ('rh-2025-243', 'trees', 'S Blackstone Ave, 58th–59th', 'seg-blackstone-5800', 41.7888, -87.59034, 'Streets & San Forestry Crew 4', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2025-06-16', '2025-08-27', '2025-09-05', 3700, 4000, 1.8, 2, false, null),
  ('rh-2025-244', 'trees', 'S Woodlawn Ave, 57th–58th', 'seg-woodlawn-5700', 41.7904, -87.59646, 'Streets & San Forestry Crew 4', 1, 'trees', '{"plantings":1}'::jsonb, '2025-08-01', '2025-09-04', '2025-09-10', 1200, 1300, 0.8, 1, false, null),
  ('rh-2025-245', 'road', 'S Blackstone Ave, 57th–58th', 'seg-blackstone-5700', 41.79093, -87.59027, 'CDOT Pothole Crew 14', 131, 'sq yd', '{"patch":2}'::jsonb, '2025-07-28', '2025-09-11', '2025-09-16', 8000, 6400, 1.3, 2, false, null),
  ('rh-2025-246', 'road', 'E 55th St, Ellis–Woodlawn', 'b-55th-ellis-woodlawn', 41.79551, -87.59839, 'CDOT Paving Crew 2', 63, 'sq yd', '{"patch":2}'::jsonb, '2025-07-14', '2025-09-15', '2025-09-17', 2200, 2500, 1.2, 1, false, null),
  ('rh-2025-247', 'road', 'E 53rd St, Kimbark–Dorchester', 'b-53rd-kimbark-dorchester', 41.79975, -87.5933, 'CDOT Pothole Crew 21', 47, 'sq yd', '{"patch":1}'::jsonb, '2025-09-05', '2025-09-17', '2025-09-19', 1900, 2200, 0.8, 1, true, '2025-09-27'),
  ('rh-2025-248', 'streetlights', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79401, -87.58756, 'CDOT Electrical Crew 7', 1, 'lights', '{"lights":1,"poles":1}'::jsonb, '2025-07-15', '2025-09-05', '2025-09-19', 3900, 3500, 0.9, 1, false, null),
  ('rh-2025-249', 'sidewalks', 'E 63rd St, Ingleside–Ellis', 'seg-63-ingleside', 41.78084, -87.60191, 'CDOT Sidewalk Crew 1', 1175, 'sq ft', '{"sidewalk":475,"ada":2}'::jsonb, '2025-06-18', '2025-09-03', '2025-09-23', 28300, 23000, 1.5, 2, false, null),
  ('rh-2025-250', 'streetlights', 'E 55th St, University–Woodlawn', 'seg-55-university', 41.79489, -87.59733, 'CDOT Electrical Crew 11', 4, 'lights', '{"lights":4,"poles":1}'::jsonb, '2025-08-02', '2025-09-18', '2025-09-26', 10600, 14600, 2.7, 2, false, null),
  ('rh-2025-251', 'road', 'E 59th St, Ingleside–Ellis', 'seg-59-ingleside', 41.78787, -87.60211, 'CDOT Paving Crew 5', 106, 'sq yd', '{"patch":2}'::jsonb, '2025-08-08', '2025-09-25', '2025-09-29', 3900, 5100, 0.7, 1, true, '2025-10-05'),
  ('rh-2025-252', 'trees', 'S Harper Ave, 51st–52nd', 'seg-harper-5100', 41.80128, -87.58863, 'Streets & San Forestry Crew 4', 8, 'trees', '{"removals":3,"plantings":5}'::jsonb, '2025-09-16', '2025-09-24', '2025-09-29', 8400, 10200, 4, 3, true, '2025-10-08'),
  ('rh-2025-253', 'road', 'S Ellis Ave, 52nd–53rd', 'seg-ellis-5200', 41.79988, -87.60123, 'CDOT Paving Crew 2', 1550, 'sq yd', '{"overlay":1550,"markings":1,"ada":2}'::jsonb, '2025-08-08', '2025-09-08', '2025-10-07', 107500, 84700, 2.7, 3, false, null),
  ('rh-2025-254', 'road', 'S Kenwood Ave, 57th–58th', 'seg-kenwood-5700', 41.79073, -87.59301, 'CDOT Paving Crew 5', 147, 'sq yd', '{"patch":2}'::jsonb, '2025-06-14', '2025-10-02', '2025-10-07', 8000, 6900, 2.5, 2, false, null),
  ('rh-2025-255', 'road', 'E 59th St, Blackstone–Harper', 'seg-59-blackstone', 41.78797, -87.58948, 'CDOT Pothole Crew 14', 218, 'sq yd', '{"patch":3}'::jsonb, '2025-07-30', '2025-10-08', '2025-10-10', 5300, 7500, 1.4, 2, false, null),
  ('rh-2025-256', 'road', 'E 59th St, Ellis–University', 'b-59th-ellis-university', 41.78785, -87.59974, 'CDOT Pothole Crew 14', 55, 'sq yd', '{"patch":1}'::jsonb, '2025-08-31', '2025-10-09', '2025-10-13', 1900, 2200, 1.1, 1, false, null),
  ('rh-2025-257', 'trees', 'S Ingleside Ave, 59th–60th', 'seg-ingleside-5900', 41.78716, -87.60258, 'Streets & San Forestry Crew 8', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2025-05-22', '2025-09-30', '2025-10-13', 6300, 7300, 1.8, 2, false, null),
  ('rh-2025-258', 'road', 'S University Ave, 51st–52nd', 'seg-university-5100', 41.80136, -87.59785, 'CDOT Paving Crew 5', 72, 'sq yd', '{"patch":2}'::jsonb, '2025-08-22', '2025-10-17', '2025-10-21', 3000, 3500, 1.2, 1, false, null),
  ('rh-2025-259', 'streetlights', 'S Cottage Grove Ave, 57th–58th', 'seg-cottage-grove-5700', 41.79073, -87.6064, 'CDOT Electrical Crew 3', 4, 'lights', '{"lights":4,"poles":1}'::jsonb, '2025-07-30', '2025-10-13', '2025-10-22', 10700, 14900, 1.6, 2, false, null),
  ('rh-2025-260', 'road', 'E 57th St, Ellis–Greenwood', 'seg-57-ellis', 41.79145, -87.60035, 'CDOT Paving Crew 9', 67, 'sq yd', '{"patch":2}'::jsonb, '2025-08-10', '2025-10-20', '2025-10-23', 3000, 2500, 1.2, 1, true, '2025-10-30'),
  ('rh-2025-261', 'road', 'S Cornell Ave, 54th–55th', 'seg-cornell-5400', 41.79584, -87.58375, 'CDOT Pothole Crew 14', 54, 'sq yd', '{"patch":1}'::jsonb, '2025-07-27', '2025-10-21', '2025-10-23', 2300, 2000, 1.3, 1, true, '2025-11-02'),
  ('rh-2025-262', 'road', 'S Cottage Grove Ave, 58th–59th', 'seg-cottage-grove-5800', 41.78842, -87.60659, 'CDOT Paving Crew 9', 41, 'sq yd', '{"patch":1}'::jsonb, '2025-09-04', '2025-10-23', '2025-10-24', 1900, 2000, 0.7, 1, false, null),
  ('rh-2025-263', 'sidewalks', 'S Cornell Ave, 52nd–53rd', 'seg-cornell-5200', 41.79983, -87.58363, 'CDOT Sidewalk Crew 1', 1650, 'sq ft', '{"sidewalk":250,"ada":4}'::jsonb, '2025-08-28', '2025-10-14', '2025-10-27', 23300, 25700, 4.7, 4, true, '2025-11-07'),
  ('rh-2025-264', 'road', 'S Dorchester Ave, 60th–61st', 'seg-dorchester-6000', 41.78474, -87.59162, 'CDOT Paving Crew 9', 42, 'sq yd', '{"patch":1}'::jsonb, '2025-09-28', '2025-10-22', '2025-10-27', 1400, 1900, 0.9, 1, false, null),
  ('rh-2025-265', 'road', 'S University Ave, 57th–58th', 'seg-university-5700', 41.79051, -87.59819, 'CDOT Pothole Crew 14', 67, 'sq yd', '{"patch":1}'::jsonb, '2025-08-06', '2025-10-23', '2025-10-27', 2400, 2700, 0.8, 1, false, null),
  ('rh-2025-266', 'trees', 'S Kenwood Ave, 55th–56th', 'seg-kenwood-5500', 41.79408, -87.59336, 'Streets & San Forestry Crew 8', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2025-09-30', '2025-10-29', '2025-11-04', 6100, 7200, 2.5, 2, true, '2025-11-05'),
  ('rh-2025-267', 'road', 'S Greenwood Ave, 52nd–53rd', 'seg-greenwood-5200', 41.79933, -87.59943, 'CDOT Paving Crew 2', 34, 'sq yd', '{"patch":1}'::jsonb, '2025-10-13', '2025-11-03', '2025-11-05', 1500, 1700, 0.8, 1, false, null),
  ('rh-2025-268', 'road', 'S Harper Ave, 56th–57th', 'seg-harper-5600', 41.79229, -87.5888, 'CDOT Pothole Crew 21', 1250, 'sq yd', '{"overlay":1250,"markings":1,"ada":2}'::jsonb, '2025-09-27', '2025-10-10', '2025-11-07', 47000, 63400, 3.9, 3, false, null),
  ('rh-2025-269', 'streetlights', 'S University Ave, 60th–61st', 'seg-university-6000', 41.78522, -87.59817, 'CDOT Electrical Crew 11', 1, 'lights', '{"lights":1}'::jsonb, '2025-10-25', '2025-11-03', '2025-11-13', 2700, 3400, 0.8, 1, false, null),
  ('rh-2025-270', 'road', 'E 57th St, Ingleside–Ellis', 'seg-57-ingleside', 41.79133, -87.60194, 'CDOT Paving Crew 5', 6500, 'sq yd', '{"overlay":6500,"markings":3}'::jsonb, '2025-08-18', '2025-11-05', '2025-11-20', 341900, 404900, 7.4, 8, false, null),
  ('rh-2025-271', 'road', 'E 57th St, Ellis–Greenwood', 'seg-57-ellis', 41.79163, -87.60046, 'CDOT Pothole Crew 14', 1950, 'sq yd', '{"overlay":1950,"markings":1,"ada":2}'::jsonb, '2025-09-24', '2025-11-06', '2025-11-21', 116200, 127100, 2.3, 3, false, null),
  ('rh-2025-272', 'road', 'S Blackstone Ave, 62nd–63rd', 'seg-blackstone-6200', 41.78112, -87.59017, 'CDOT Paving Crew 9', 93, 'sq yd', '{"patch":2}'::jsonb, '2025-09-20', '2025-11-24', '2025-11-24', 5200, 4200, 0.9, 1, true, '2025-11-27'),
  ('rh-2025-273', 'streetlights', 'S Cottage Grove Ave, 59th–60th', 'seg-cottage-grove-5900', 41.78669, -87.60674, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2,"poles":1}'::jsonb, '2025-09-08', '2025-11-21', '2025-11-28', 7200, 6200, 1.2, 1, false, null),
  ('rh-2025-274', 'trees', 'S Dorchester Ave, 56th–57th', 'b-dorchester-5600', 41.79205, -87.59149, 'Streets & San Forestry Crew 8', 8, 'trees', '{"removals":3,"plantings":5}'::jsonb, '2025-09-04', '2025-12-02', '2025-12-08', 9900, 11100, 2.6, 3, false, null),
  ('rh-2025-275', 'streetlights', 'S University Ave, 59th–60th', 'b-university-5900', 41.78654, -87.59795, 'CDOT Electrical Crew 3', 2, 'lights', '{"lights":2}'::jsonb, '2025-09-06', '2025-12-05', '2025-12-10', 6300, 5700, 2.5, 2, true, '2025-12-17'),
  ('rh-2025-276', 'streetlights', 'S Kimbark Ave, 56th–57th', 'seg-kimbark-5600', 41.79268, -87.59482, 'CDOT Electrical Crew 11', 4, 'lights', '{"lights":4}'::jsonb, '2025-10-31', '2025-11-28', '2025-12-11', 10400, 14100, 1.1, 1, false, null),
  ('rh-2025-277', 'road', 'E 59th St, Cottage Grove–Drexel', 'seg-59-cottage-grove', 41.78752, -87.60511, 'CDOT Paving Crew 5', 1250, 'sq yd', '{"overlay":1250,"markings":1}'::jsonb, '2025-08-03', '2025-11-13', '2025-12-15', 61000, 82200, 4.2, 4, true, '2025-12-20'),
  ('rh-2025-278', 'trees', 'E 59th St, Ingleside–Ellis', 'seg-59-ingleside', 41.78749, -87.60188, 'Streets & San Forestry Crew 8', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2025-07-24', '2025-12-09', '2025-12-15', 2700, 2500, 1.1, 1, false, null),
  ('rh-2025-279', 'trees', 'S Woodlawn Ave, 57th–58th', 'seg-woodlawn-5700', 41.79076, -87.59659, 'Streets & San Forestry Crew 4', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2025-12-02', '2025-12-11', '2025-12-15', 4800, 4500, 0.9, 1, false, null),
  ('rh-2025-280', 'streetlights', 'S Ingleside Ave, 62nd–63rd', 'seg-ingleside-6200', 41.78112, -87.60258, 'CDOT Electrical Crew 7', 1, 'lights', '{"lights":1,"poles":1}'::jsonb, '2025-11-01', '2025-12-01', '2025-12-16', 3000, 3700, 1.2, 1, true, '2025-12-22'),
  ('rh-2025-281', 'streetlights', 'S Woodlawn Ave, 60th–61st', 'seg-woodlawn-6000', 41.78521, -87.59655, 'CDOT Electrical Crew 11', 2, 'lights', '{"lights":2}'::jsonb, '2025-09-03', '2025-12-11', '2025-12-16', 6200, 7000, 2.5, 2, true, '2025-12-18'),
  ('rh-2025-282', 'road', 'S Ellis Ave, 62nd–63rd', 'seg-ellis-6200', 41.78155, -87.60124, 'CDOT Paving Crew 9', 52, 'sq yd', '{"patch":1}'::jsonb, '2025-09-30', '2025-12-19', '2025-12-23', 2200, 2600, 1.5, 2, false, null),
  ('rh-2025-283', 'trees', 'E 51st St, Kimbark–Kenwood', 'seg-51-kimbark', 41.80244, -87.59381, 'Streets & San Forestry Crew 8', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2025-12-09', '2025-12-18', '2025-12-26', 3300, 3800, 1.2, 1, false, null),
  ('rh-2025-284', 'road', 'S Harper Ave, 51st–52nd', 'seg-harper-5100', 41.8015, -87.58895, 'CDOT Paving Crew 5', 178, 'sq yd', '{"patch":3}'::jsonb, '2025-09-22', '2025-12-24', '2025-12-26', 11100, 9500, 2.4, 3, true, '2025-12-27'),
  ('rh-2026-285', 'streetlights', 'S Woodlawn Ave, 53rd–54th', 'seg-woodlawn-5300', 41.79756, -87.59659, 'CDOT Electrical Crew 3', 2, 'lights', '{"lights":2,"poles":1}'::jsonb, '2025-09-26', '2025-12-25', '2026-01-01', 6300, 7800, 1.8, 2, false, null),
  ('rh-2026-286', 'streetlights', 'E 57th St, Ellis–Greenwood', 'seg-57-ellis', 41.79152, -87.60037, 'CDOT Electrical Crew 3', 2, 'lights', '{"lights":2}'::jsonb, '2025-10-16', '2025-12-23', '2026-01-02', 5700, 7100, 1.5, 2, false, null),
  ('rh-2026-287', 'trees', 'S Ellis Ave, 59th–60th', 'seg-ellis-5900', 41.78682, -87.60114, 'Streets & San Forestry Crew 8', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2025-08-21', '2026-01-05', '2026-01-09', 2400, 2700, 0.8, 1, true, '2026-01-17'),
  ('rh-2026-288', 'sidewalks', 'S Ellis Ave, 55th–56th', 'b-ellis-5500', 41.79422, -87.60122, 'CDOT Sidewalk Crew 6', 775, 'sq ft', '{"sidewalk":775}'::jsonb, '2025-12-22', '2026-01-07', '2026-01-13', 12300, 13300, 1.6, 2, false, null),
  ('rh-2026-289', 'road', 'S Kimbark Ave, 61st–62nd', 'seg-kimbark-6100', 41.7829, -87.59467, 'CDOT Pothole Crew 21', 105, 'sq yd', '{"patch":2}'::jsonb, '2025-11-23', '2026-01-15', '2026-01-19', 3800, 4200, 3.2, 3, true, '2026-01-23'),
  ('rh-2026-290', 'road', 'S Ellis Ave, 55th–56th', 'b-ellis-5500', 41.7944, -87.60148, 'CDOT Paving Crew 5', 60, 'sq yd', '{"patch":1}'::jsonb, '2025-12-01', '2026-01-21', '2026-01-27', 2500, 2600, 1.9, 2, false, null),
  ('rh-2026-291', 'road', 'S Kimbark Ave, 59th–60th', 'seg-kimbark-5900', 41.78677, -87.59464, 'CDOT Paving Crew 9', 160, 'sq yd', '{"patch":3}'::jsonb, '2025-12-24', '2026-01-27', '2026-01-30', 8600, 7000, 2.5, 3, false, null),
  ('rh-2026-292', 'road', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.79969, -87.59781, 'CDOT Paving Crew 2', 136, 'sq yd', '{"patch":2}'::jsonb, '2026-01-04', '2026-02-06', '2026-02-09', 4900, 5600, 1.7, 2, true, '2026-02-19'),
  ('rh-2026-293', 'trees', 'E 53rd St, Blackstone–Harper', 'seg-53-blackstone', 41.79843, -87.58936, 'Streets & San Forestry Crew 8', 8, 'trees', '{"removals":3,"plantings":5}'::jsonb, '2026-01-31', '2026-02-16', '2026-02-18', 7100, 9200, 1.8, 2, false, null),
  ('rh-2026-294', 'streetlights', 'S Cottage Grove Ave, 53rd–54th', 'seg-cottage-grove-5300', 41.79821, -87.60642, 'CDOT Electrical Crew 7', 1, 'lights', '{"lights":1}'::jsonb, '2026-01-08', '2026-02-17', '2026-02-20', 3100, 3600, 1.1, 1, true, '2026-03-01'),
  ('rh-2026-295', 'road', 'E 55th St, Ellis–Woodlawn', 'b-55th-ellis-woodlawn', 41.79509, -87.59855, 'CDOT Paving Crew 2', 34, 'sq yd', '{"patch":1}'::jsonb, '2026-01-04', '2026-02-19', '2026-02-23', 1300, 1600, 0.9, 1, false, null),
  ('rh-2026-296', 'road', 'S Woodlawn Ave, 55th–56th', 'seg-woodlawn-5500', 41.79414, -87.59632, 'CDOT Pothole Crew 21', 56, 'sq yd', '{"patch":1}'::jsonb, '2025-12-17', '2026-02-26', '2026-02-27', 2400, 2900, 0.8, 1, false, null),
  ('rh-2026-297', 'road', 'S Kimbark Ave, 56th–57th', 'seg-kimbark-5600', 41.79241, -87.59499, 'CDOT Pothole Crew 14', 114, 'sq yd', '{"patch":2}'::jsonb, '2025-12-13', '2026-03-05', '2026-03-09', 5200, 5400, 2.3, 2, false, null),
  ('rh-2026-298', 'road', 'S Kimbark Ave, 54th–55th', 'b-kimbark-5400', 41.79632, -87.5947, 'CDOT Pothole Crew 21', 54, 'sq yd', '{"patch":1}'::jsonb, '2026-01-04', '2026-03-06', '2026-03-10', 3100, 2800, 0.8, 1, true, '2026-03-21'),
  ('rh-2026-299', 'sidewalks', 'S Cottage Grove Ave, 53rd–54th', 'seg-cottage-grove-5300', 41.79755, -87.60657, 'CDOT Sidewalk Crew 6', 3275, 'sq ft', '{"sidewalk":1875,"ada":4}'::jsonb, '2026-02-10', '2026-03-05', '2026-03-13', 77100, 70600, 5.7, 7, false, null),
  ('rh-2026-300', 'road', 'E 63rd St, Dorchester–Blackstone', 'seg-63-dorchester', 41.78024, -87.59074, 'CDOT Pothole Crew 21', 222, 'sq yd', '{"patch":3}'::jsonb, '2026-02-17', '2026-03-10', '2026-03-16', 12800, 11800, 3.3, 3, true, '2026-03-17'),
  ('rh-2026-301', 'trees', 'S University Ave, 53rd–54th', 'seg-university-5300', 41.79818, -87.59808, 'Streets & San Forestry Crew 4', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2026-02-17', '2026-03-13', '2026-03-25', 2500, 3000, 1.8, 2, false, null),
  ('rh-2026-302', 'trees', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79053, -87.58635, 'Streets & San Forestry Crew 4', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2025-11-22', '2026-03-18', '2026-03-30', 2100, 2400, 1.3, 1, true, '2026-04-01'),
  ('rh-2026-303', 'road', 'S Woodlawn Ave, 54th–55th', 'seg-woodlawn-5400', 41.79609, -87.59655, 'CDOT Pothole Crew 21', 92, 'sq yd', '{"patch":2}'::jsonb, '2025-12-29', '2026-03-25', '2026-03-31', 4300, 4100, 2.3, 2, true, '2026-04-10'),
  ('rh-2026-304', 'road', 'S Ellis Ave, 59th–60th', 'seg-ellis-5900', 41.78692, -87.60119, 'CDOT Paving Crew 9', 74, 'sq yd', '{"patch":2}'::jsonb, '2025-12-29', '2026-04-01', '2026-04-01', 2600, 3300, 1.2, 1, true, '2026-04-04'),
  ('rh-2026-305', 'trees', 'S Drexel Ave, 52nd–53rd', 'seg-drexel-5200', 41.79964, -87.60402, 'Streets & San Forestry Crew 8', 1, 'trees', '{"plantings":1}'::jsonb, '2025-11-12', '2026-03-24', '2026-04-02', 1100, 1200, 1.5, 2, true, '2026-04-10'),
  ('rh-2026-306', 'streetlights', 'S Kenwood Ave, 62nd–63rd', 'seg-kenwood-6200', 41.78144, -87.59327, 'CDOT Electrical Crew 11', 2, 'lights', '{"lights":2}'::jsonb, '2026-02-23', '2026-04-02', '2026-04-08', 6500, 7400, 1.1, 1, true, '2026-04-17'),
  ('rh-2026-307', 'streetlights', 'S Kimbark Ave, 60th–61st', 'seg-kimbark-6000', 41.78503, -87.59462, 'CDOT Electrical Crew 3', 4, 'lights', '{"lights":4}'::jsonb, '2026-03-10', '2026-03-24', '2026-04-10', 15300, 12800, 2.4, 2, true, '2026-04-20'),
  ('rh-2026-308', 'road', 'S Drexel Ave, 53rd–54th', 'seg-drexel-5300', 41.79743, -87.60399, 'CDOT Paving Crew 5', 75, 'sq yd', '{"patch":2}'::jsonb, '2026-02-03', '2026-04-09', '2026-04-13', 2400, 2700, 0.8, 1, false, null),
  ('rh-2026-309', 'sidewalks', 'S Dorchester Ave, 56th–57th', 'b-dorchester-5600', 41.79275, -87.59171, 'CDOT Sidewalk Crew 6', 1075, 'sq ft', '{"sidewalk":375,"ada":2}'::jsonb, '2026-02-10', '2026-03-27', '2026-04-16', 17600, 15100, 2.5, 3, false, null),
  ('rh-2026-310', 'sidewalks', 'S Kimbark Ave, 58th–59th', 'seg-kimbark-5800', 41.78895, -87.59467, 'CDOT Sidewalk Crew 6', 1000, 'sq ft', '{"sidewalk":300,"ada":2}'::jsonb, '2026-01-07', '2026-04-14', '2026-04-20', 23600, 21200, 1.6, 2, false, null),
  ('rh-2026-311', 'road', 'S Ingleside Ave, 53rd–54th', 'seg-ingleside-5300', 41.79787, -87.60257, 'CDOT Paving Crew 2', 61, 'sq yd', '{"patch":2}'::jsonb, '2026-01-14', '2026-04-21', '2026-04-21', 2400, 2800, 1.1, 1, true, '2026-04-24'),
  ('rh-2026-312', 'sidewalks', 'E 53rd St, Blackstone–Harper', 'seg-53-blackstone', 41.79892, -87.58944, 'CDOT Sidewalk Crew 6', 3375, 'sq ft', '{"sidewalk":1975,"ada":4}'::jsonb, '2026-01-03', '2026-04-07', '2026-04-23', 54300, 60100, 7.7, 7, true, '2026-04-26'),
  ('rh-2026-313', 'road', 'S Greenwood Ave, 52nd–53rd', 'seg-greenwood-5200', 41.80002, -87.59965, 'CDOT Pothole Crew 21', 58, 'sq yd', '{"patch":1}'::jsonb, '2026-04-09', '2026-04-23', '2026-04-23', 2700, 2200, 1.1, 1, false, null),
  ('rh-2026-314', 'sidewalks', 'S Kenwood Ave, 53rd–54th', 'seg-kenwood-5300', 41.79812, -87.59335, 'CDOT Sidewalk Crew 6', 550, 'sq ft', '{"sidewalk":550}'::jsonb, '2026-02-08', '2026-04-13', '2026-04-24', 9600, 8800, 1.2, 1, true, '2026-05-01'),
  ('rh-2026-315', 'road', 'E 63rd St, Kenwood–Dorchester', 'seg-63-kenwood', 41.78093, -87.59239, 'CDOT Paving Crew 2', 129, 'sq yd', '{"patch":2}'::jsonb, '2026-03-23', '2026-04-24', '2026-04-27', 4700, 5100, 0.8, 1, true, '2026-05-06'),
  ('rh-2026-316', 'streetlights', 'E 57th St, Kimbark–Kenwood', 'seg-57-kimbark', 41.79185, -87.59413, 'CDOT Electrical Crew 3', 8, 'lights', '{"lights":8}'::jsonb, '2026-03-11', '2026-04-23', '2026-04-28', 39500, 32900, 1.7, 2, true, '2026-05-04'),
  ('rh-2026-317', 'road', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79399, -87.58766, 'CDOT Pothole Crew 21', 67, 'sq yd', '{"patch":1}'::jsonb, '2026-03-18', '2026-04-29', '2026-04-30', 3100, 2700, 1.2, 1, true, '2026-05-06'),
  ('rh-2026-318', 'sidewalks', 'E 63rd St, Dorchester–Blackstone', 'seg-63-dorchester', 41.78047, -87.59104, 'CDOT Sidewalk Crew 1', 1725, 'sq ft', '{"sidewalk":1025,"ada":2}'::jsonb, '2026-01-02', '2026-04-21', '2026-05-01', 23900, 29900, 5.1, 6, false, null),
  ('rh-2026-319', 'road', 'E 59th St, Ellis–University', 'b-59th-ellis-university', 41.78818, -87.59983, 'CDOT Pothole Crew 14', 60, 'sq yd', '{"patch":1}'::jsonb, '2026-02-16', '2026-05-06', '2026-05-11', 2600, 2800, 0.9, 1, true, '2026-05-17'),
  ('rh-2026-320', 'sidewalks', 'S Cornell Ave, 54th–55th', 'seg-cornell-5400', 41.79619, -87.58387, 'CDOT Sidewalk Crew 6', 900, 'sq ft', '{"sidewalk":900}'::jsonb, '2026-03-22', '2026-05-04', '2026-05-12', 11900, 12700, 2.7, 3, false, null),
  ('rh-2026-321', 'trees', 'S Ellis Ave, 54th–55th', 'seg-ellis-5400', 41.79607, -87.60121, 'Streets & San Forestry Crew 8', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2026-03-08', '2026-05-07', '2026-05-13', 8400, 7500, 1.6, 2, true, '2026-05-25'),
  ('rh-2026-322', 'road', 'E 51st St, Kenwood–Dorchester', 'seg-51-kenwood', 41.80248, -87.59237, 'CDOT Pothole Crew 14', 155, 'sq yd', '{"patch":3}'::jsonb, '2026-01-24', '2026-05-14', '2026-05-15', 7100, 7400, 0.9, 1, true, '2026-05-22'),
  ('rh-2026-323', 'road', 'E 63rd St, Kimbark–Kenwood', 'seg-63-kimbark', 41.78055, -87.59401, 'CDOT Pothole Crew 14', 1700, 'sq yd', '{"overlay":1700,"markings":1,"ada":2}'::jsonb, '2026-03-17', '2026-04-28', '2026-05-19', 98500, 90500, 2.7, 3, false, null),
  ('rh-2026-324', 'road', 'S Drexel Ave, 54th–55th', 'seg-drexel-5400', 41.79613, -87.604, 'CDOT Paving Crew 5', 2300, 'sq yd', '{"overlay":2300,"markings":1,"ada":2}'::jsonb, '2026-02-19', '2026-05-01', '2026-05-19', 105200, 135500, 3.2, 4, false, null),
  ('rh-2026-325', 'road', 'S Kimbark Ave, 58th–59th', 'seg-kimbark-5800', 41.78908, -87.59495, 'CDOT Paving Crew 9', 184, 'sq yd', '{"patch":3}'::jsonb, '2026-01-29', '2026-05-19', '2026-05-20', 7000, 6600, 1.7, 2, true, '2026-05-22'),
  ('rh-2026-326', 'streetlights', 'S Ellis Ave, 51st–52nd', 'seg-ellis-5100', 41.80155, -87.60126, 'CDOT Electrical Crew 7', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2026-03-04', '2026-05-19', '2026-05-28', 50800, 48600, 2.5, 3, false, null),
  ('rh-2026-327', 'road', 'E 59th St, Blackstone–Harper', 'seg-59-blackstone', 41.78817, -87.58965, 'CDOT Paving Crew 2', 72, 'sq yd', '{"patch":1}'::jsonb, '2026-02-19', '2026-05-26', '2026-05-29', 3100, 3500, 1.2, 1, true, '2026-06-01'),
  ('rh-2026-328', 'road', 'S Cottage Grove Ave, 57th–58th', 'seg-cottage-grove-5700', 41.79083, -87.60653, 'CDOT Paving Crew 2', 32, 'sq yd', '{"patch":1}'::jsonb, '2026-03-22', '2026-06-02', '2026-06-03', 1400, 1300, 0.9, 1, false, null),
  ('rh-2026-329', 'streetlights', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.79972, -87.59819, 'CDOT Electrical Crew 11', 12, 'lights', '{"lights":12}'::jsonb, '2026-05-21', '2026-05-28', '2026-06-03', 29700, 36300, 4.5, 4, true, '2026-06-05'),
  ('rh-2026-330', 'road', 'S Kenwood Ave, 57th–58th', 'seg-kenwood-5700', 41.79064, -87.59333, 'CDOT Pothole Crew 14', 89, 'sq yd', '{"patch":2}'::jsonb, '2026-02-22', '2026-06-05', '2026-06-05', 3300, 4100, 0.9, 1, false, null),
  ('rh-2026-331', 'road', 'S Cornell Ave, 54th–55th', 'seg-cornell-5400', 41.79622, -87.58394, 'CDOT Pothole Crew 14', 2100, 'sq yd', '{"overlay":2100,"markings":1,"ada":2}'::jsonb, '2026-04-01', '2026-05-18', '2026-06-08', 88900, 102200, 1.8, 2, true, '2026-06-11'),
  ('rh-2026-332', 'road', 'S Drexel Ave, 51st–52nd', 'seg-drexel-5100', 41.80124, -87.60394, 'CDOT Paving Crew 5', 5450, 'sq yd', '{"overlay":5450,"markings":2}'::jsonb, '2026-03-26', '2026-05-22', '2026-06-08', 245600, 268600, 4.5, 4, true, '2026-06-15'),
  ('rh-2026-333', 'streetlights', 'S Kenwood Ave, 53rd–54th', 'seg-kenwood-5300', 41.79821, -87.59338, 'CDOT Electrical Crew 3', 1, 'lights', '{"lights":1,"poles":1}'::jsonb, '2026-04-26', '2026-05-29', '2026-06-08', 3500, 3800, 1.9, 2, false, null),
  ('rh-2026-334', 'road', 'S Cottage Grove Ave, 56th–57th', 'seg-cottage-grove-5600', 41.79267, -87.60657, 'CDOT Paving Crew 2', 61, 'sq yd', '{"patch":1}'::jsonb, '2026-05-01', '2026-06-09', '2026-06-09', 2800, 3000, 0.8, 1, true, '2026-06-15'),
  ('rh-2026-335', 'road', 'S Dorchester Ave, 55th–56th', 'seg-dorchester-5500', 41.79405, -87.59142, 'CDOT Paving Crew 2', 178, 'sq yd', '{"patch":3}'::jsonb, '2026-04-29', '2026-06-11', '2026-06-12', 7200, 7900, 1.9, 2, true, '2026-06-17'),
  ('rh-2026-336', 'road', 'S Kimbark Ave, 60th–61st', 'seg-kimbark-6000', 41.78511, -87.59463, 'CDOT Pothole Crew 21', 59, 'sq yd', '{"patch":1}'::jsonb, '2026-05-06', '2026-06-10', '2026-06-15', 2700, 2500, 0.9, 1, true, '2026-06-25'),
  ('rh-2026-337', 'sidewalks', 'S University Ave, 60th–61st', 'seg-university-6000', 41.78488, -87.59802, 'CDOT Sidewalk Crew 1', 250, 'sq ft', '{"sidewalk":250}'::jsonb, '2026-04-02', '2026-06-03', '2026-06-15', 4900, 4500, 1.6, 2, false, null),
  ('rh-2026-338', 'streetlights', 'E 57th St, Kimbark–Kenwood', 'seg-57-kimbark', 41.79143, -87.59399, 'CDOT Electrical Crew 3', 1, 'lights', '{"lights":1}'::jsonb, '2026-04-26', '2026-06-18', '2026-06-24', 3700, 3300, 0.9, 1, false, null),
  ('rh-2026-339', 'road', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79091, -87.58632, 'CDOT Paving Crew 9', 68, 'sq yd', '{"patch":1}'::jsonb, '2026-04-07', '2026-06-25', '2026-06-25', 2600, 3200, 0.9, 1, false, null),
  ('rh-2026-340', 'road', 'S Ingleside Ave, 58th–59th', 'seg-ingleside-5800', 41.78834, -87.60262, 'CDOT Paving Crew 5', 1250, 'sq yd', '{"overlay":1250,"markings":1,"ada":2}'::jsonb, '2026-05-08', '2026-06-01', '2026-06-26', 72800, 66200, 1.9, 2, true, '2026-06-28'),
  ('rh-2026-341', 'road', 'S Ingleside Ave, 61st–62nd', 'seg-ingleside-6100', 41.78334, -87.6025, 'CDOT Pothole Crew 21', 2950, 'sq yd', '{"overlay":2950,"markings":1}'::jsonb, '2026-03-01', '2026-06-09', '2026-06-30', 136900, 152800, 3.5, 4, true, '2026-07-06'),
  ('rh-2026-342', 'trees', 'S Harper Ave, 55th–56th', 'seg-harper-5500', 41.79412, -87.58871, 'Streets & San Forestry Crew 8', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2026-03-21', '2026-06-29', '2026-07-01', 4000, 3800, 1, 1, false, null),
  ('rh-2026-343', 'road', 'S Kenwood Ave, 56th–57th', 'seg-kenwood-5600', 41.79251, -87.59324, 'CDOT Paving Crew 2', 42, 'sq yd', '{"patch":1}'::jsonb, '2026-03-12', '2026-06-30', '2026-07-02', 1500, 1800, 1.2, 1, true, '2026-07-09'),
  ('rh-2026-344', 'road', 'E 55th St, Ellis–Woodlawn', 'b-55th-ellis-woodlawn', 41.79546, -87.59854, 'CDOT Pothole Crew 14', 104, 'sq yd', '{"patch":3}'::jsonb, '2026-03-14', '2026-07-02', '2026-07-06', 3300, 3800, 1.1, 1, true, '2026-07-07'),
  ('rh-2026-345', 'road', 'S Dorchester Ave, 55th–56th', 'seg-dorchester-5500', 41.79455, -87.59168, 'CDOT Pothole Crew 21', 8050, 'sq yd', '{"overlay":8050,"markings":4,"ada":8}'::jsonb, '2026-05-08', '2026-06-16', '2026-07-07', 410400, 445000, 11.1, 9, true, '2026-07-15'),
  ('rh-2026-346', 'trees', 'S Drexel Ave, 54th–55th', 'seg-drexel-5400', 41.79639, -87.60406, 'Streets & San Forestry Crew 4', 5, 'trees', '{"removals":2,"plantings":3}'::jsonb, '2026-05-05', '2026-07-03', '2026-07-13', 6700, 6000, 2.1, 2, true, '2026-07-20'),
  ('rh-2026-347', 'streetlights', 'S Stony Island Ave, 57th–58th', 'seg-stony-island-5700', 41.79092, -87.58655, 'CDOT Electrical Crew 3', 12, 'lights', '{"lights":12,"poles":4}'::jsonb, '2026-05-09', '2026-07-06', '2026-07-13', 30600, 38400, 2.7, 3, false, null),
  ('rh-2026-348', 'road', 'E 53rd St, Kimbark–Dorchester', 'b-53rd-kimbark-dorchester', 41.79965, -87.5933, 'CDOT Pothole Crew 21', 62, 'sq yd', '{"patch":2}'::jsonb, '2026-05-19', '2026-07-14', '2026-07-16', 3000, 3100, 0.9, 1, true, '2026-07-17'),
  ('rh-2026-349', 'trees', 'E 53rd St, Drexel–Ingleside', 'seg-53-drexel', 41.79907, -87.60324, 'Streets & San Forestry Crew 8', 1, 'trees', '{"plantings":1}'::jsonb, '2026-04-10', '2026-07-03', '2026-07-16', 1200, 1300, 0.9, 1, true, '2026-07-22'),
  ('rh-2026-350', 'trees', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.79995, -87.5981, 'Streets & San Forestry Crew 4', 1, 'trees', '{"plantings":1}'::jsonb, '2026-02-23', '2026-07-07', '2026-07-17', 1400, 1500, 0.9, 1, false, null),
  ('rh-2026-351', 'road', 'S Woodlawn Ave, 59th–60th', 'seg-woodlawn-5900', 41.78702, -87.59646, 'CDOT Paving Crew 5', 59, 'sq yd', '{"patch":1}'::jsonb, '2026-06-09', '2026-07-20', '2026-07-20', 2300, 2700, 1.2, 1, true, '2026-07-25'),
  ('rh-2026-352', 'road', 'S Kimbark Ave, 57th–58th', 'seg-kimbark-5700', 41.79057, -87.59475, 'CDOT Paving Crew 2', 1700, 'sq yd', '{"overlay":1700,"markings":1,"ada":2}'::jsonb, '2026-05-04', '2026-07-07', '2026-07-23', 119600, 107400, 2.5, 3, false, null),
  ('rh-2026-353', 'road', 'S Dorchester Ave, 56th–57th', 'b-dorchester-5600', 41.79238, -87.59177, 'CDOT Pothole Crew 21', 64, 'sq yd', '{"patch":1}'::jsonb, '2026-06-22', '2026-07-24', '2026-07-24', 2200, 2800, 0.9, 1, true, '2026-08-03'),
  ('rh-2026-354', 'sidewalks', 'S Ellis Ave, 55th–56th', 'b-ellis-5500', 41.79386, -87.6014, 'CDOT Sidewalk Crew 6', 1850, 'sq ft', '{"sidewalk":1150,"ada":2}'::jsonb, '2026-04-23', '2026-07-14', '2026-07-24', 40800, 34800, 4.5, 4, true, '2026-08-04'),
  ('rh-2026-355', 'trees', 'S Drexel Ave, 59th–60th', 'seg-drexel-5900', 41.78707, -87.60411, 'Streets & San Forestry Crew 4', 4, 'trees', '{"removals":2,"plantings":2}'::jsonb, '2026-06-27', '2026-07-20', '2026-07-27', 4400, 4600, 1.9, 2, true, '2026-08-03'),
  ('rh-2026-356', 'road', 'E 63rd St, Kimbark–Kenwood', 'seg-63-kimbark', 41.78089, -87.59381, 'CDOT Paving Crew 5', 196, 'sq yd', '{"patch":3}'::jsonb, '2026-04-26', '2026-07-28', '2026-07-31', 7200, 8200, 2.2, 2, false, null),
  ('rh-2026-357', 'road', 'S Ingleside Ave, 57th–58th', 'seg-ingleside-5700', 41.79067, -87.60282, 'CDOT Paving Crew 5', 3150, 'sq yd', '{"overlay":3150,"markings":1,"ada":2}'::jsonb, '2026-04-04', '2026-07-13', '2026-08-07', 220800, 183200, 3.1, 4, false, null),
  ('rh-2026-358', 'trees', 'S Ellis Ave, 52nd–53rd', 'seg-ellis-5200', 41.79939, -87.60124, 'Streets & San Forestry Crew 8', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2026-05-27', '2026-07-30', '2026-08-10', 3200, 3700, 2.3, 2, true, '2026-08-15'),
  ('rh-2026-359', 'sidewalks', 'S Kenwood Ave, 58th–59th', 'seg-kenwood-5800', 41.78887, -87.593, 'CDOT Sidewalk Crew 6', 1050, 'sq ft', '{"sidewalk":350,"ada":2}'::jsonb, '2026-06-04', '2026-07-31', '2026-08-10', 18200, 17200, 2.5, 3, true, '2026-08-17'),
  ('rh-2026-360', 'road', 'S Ellis Ave, 60th–61st', 'seg-ellis-6000', 41.78499, -87.60148, 'CDOT Paving Crew 5', 1650, 'sq yd', '{"overlay":1650,"markings":1,"ada":2}'::jsonb, '2026-04-07', '2026-07-15', '2026-08-13', 123800, 104800, 2.7, 3, true, '2026-08-25'),
  ('rh-2026-361', 'road', 'S Harper Ave, 58th–59th', 'seg-harper-5800', 41.789, -87.58894, 'CDOT Pothole Crew 21', 167, 'sq yd', '{"patch":3}'::jsonb, '2026-07-08', '2026-08-12', '2026-08-13', 6300, 6000, 0.8, 1, false, null),
  ('rh-2026-362', 'road', 'S Dorchester Ave, 60th–61st', 'seg-dorchester-6000', 41.78485, -87.59152, 'CDOT Pothole Crew 14', 2500, 'sq yd', '{"overlay":2500,"markings":1,"ada":2}'::jsonb, '2026-04-24', '2026-07-29', '2026-08-17', 139400, 147400, 4.4, 5, true, '2026-08-23'),
  ('rh-2026-363', 'road', 'S Ingleside Ave, 59th–60th', 'seg-ingleside-5900', 41.78663, -87.60283, 'CDOT Pothole Crew 21', 155, 'sq yd', '{"patch":3}'::jsonb, '2026-05-24', '2026-08-14', '2026-08-17', 7800, 7000, 1.7, 2, false, null),
  ('rh-2026-364', 'road', 'S Kenwood Ave, 58th–59th', 'seg-kenwood-5800', 41.78858, -87.59327, 'CDOT Pothole Crew 21', 54, 'sq yd', '{"patch":1}'::jsonb, '2026-05-17', '2026-08-13', '2026-08-17', 2100, 2300, 0.9, 1, false, null),
  ('rh-2026-365', 'road', 'S Ingleside Ave, 54th–55th', 'seg-ingleside-5400', 41.79626, -87.60289, 'CDOT Paving Crew 2', 66, 'sq yd', '{"patch":1}'::jsonb, '2026-06-08', '2026-08-17', '2026-08-19', 3300, 3000, 1.1, 1, true, '2026-08-31'),
  ('rh-2026-366', 'trees', 'S Kenwood Ave, 57th–58th', 'seg-kenwood-5700', 41.79023, -87.59314, 'Streets & San Forestry Crew 8', 12, 'trees', '{"removals":5,"plantings":7}'::jsonb, '2026-07-27', '2026-08-11', '2026-08-21', 17100, 15100, 3.6, 3, false, null),
  ('rh-2026-367', 'road', 'S Cottage Grove Ave, 61st–62nd', 'seg-cottage-grove-6100', 41.78356, -87.60657, 'CDOT Pothole Crew 14', 2450, 'sq yd', '{"overlay":2450,"markings":1,"ada":2}'::jsonb, '2026-06-19', '2026-08-03', '2026-08-27', 143300, 149800, 3.5, 4, true, '2026-08-30'),
  ('rh-2026-368', 'road', 'S Stony Island Ave, 56th–57th', 'seg-stony-island-5600', 41.79216, -87.58637, 'CDOT Paving Crew 9', 193, 'sq yd', '{"patch":3}'::jsonb, '2026-07-23', '2026-08-26', '2026-08-27', 7900, 9100, 1.6, 2, false, null),
  ('rh-2026-369', 'sidewalks', 'S Kenwood Ave, 54th–55th', 'seg-kenwood-5400', 41.7957, -87.59327, 'CDOT Sidewalk Crew 1', 300, 'sq ft', '{"sidewalk":300}'::jsonb, '2026-07-14', '2026-08-20', '2026-08-28', 4800, 5400, 1.9, 2, false, null),
  ('rh-2026-370', 'trees', 'E 59th St, Ellis–University', 'b-59th-ellis-university', 41.78791, -87.59962, 'Streets & San Forestry Crew 8', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2026-05-26', '2026-08-25', '2026-09-01', 3300, 2800, 0.8, 1, true, '2026-09-03'),
  ('rh-2026-371', 'sidewalks', 'S Blackstone Ave, 51st–52nd', 'seg-blackstone-5100', 41.80152, -87.59029, 'CDOT Sidewalk Crew 1', 1600, 'sq ft', '{"sidewalk":1600}'::jsonb, '2026-05-09', '2026-08-18', '2026-09-02', 29800, 26200, 5.6, 5, false, null),
  ('rh-2026-372', 'road', 'S Cornell Ave, 54th–55th', 'seg-cornell-5400', 41.79641, -87.58386, 'CDOT Paving Crew 2', 5250, 'sq yd', '{"overlay":5250,"markings":2,"ada":4}'::jsonb, '2026-05-29', '2026-08-11', '2026-09-07', 239300, 283300, 7.5, 7, false, null),
  ('rh-2026-373', 'road', 'S University Ave, 52nd–53rd', 'seg-university-5200', 41.80004, -87.5978, 'CDOT Paving Crew 2', 5400, 'sq yd', '{"overlay":5400,"markings":2}'::jsonb, '2026-05-12', '2026-08-18', '2026-09-09', 287000, 334800, 7.5, 9, true, '2026-09-10'),
  ('rh-2026-374', 'trees', 'E 63rd St, Ingleside–Ellis', 'seg-63-ingleside', 41.78027, -87.60193, 'Streets & San Forestry Crew 8', 1, 'trees', '{"plantings":1}'::jsonb, '2026-07-07', '2026-09-04', '2026-09-14', 1400, 1300, 1.2, 1, false, null),
  ('rh-2026-375', 'trees', 'E 63rd St, Kenwood–Dorchester', 'seg-63-kenwood', 41.78045, -87.59233, 'Streets & San Forestry Crew 8', 3, 'trees', '{"removals":1,"plantings":2}'::jsonb, '2026-04-17', '2026-09-03', '2026-09-14', 4400, 3800, 1.1, 1, true, '2026-09-22'),
  ('rh-2026-376', 'trees', 'S Lake Park Ave, 55th–56th', 'b-lakepark-5500', 41.79436, -87.58776, 'Streets & San Forestry Crew 8', 2, 'trees', '{"removals":1,"plantings":1}'::jsonb, '2026-05-05', '2026-09-08', '2026-09-15', 2900, 2500, 1.2, 1, true, '2026-09-18'),
  ('rh-2026-377', 'road', 'S Cottage Grove Ave, 53rd–54th', 'seg-cottage-grove-5300', 41.79812, -87.60678, 'CDOT Pothole Crew 21', 30, 'sq yd', '{"patch":1}'::jsonb, '2026-08-16', '2026-09-21', '2026-09-21', 1000, 1200, 0.8, 1, true, '2026-09-26'),
  ('rh-2026-378', 'road', 'S Ingleside Ave, 57th–58th', 'seg-ingleside-5700', 41.79055, -87.60262, 'CDOT Pothole Crew 14', 113, 'sq yd', '{"patch":3}'::jsonb, '2026-08-29', '2026-09-21', '2026-09-21', 4800, 4200, 0.9, 1, true, '2026-09-27'),
  ('rh-2026-379', 'road', 'S Harper Ave, 58th–59th', 'seg-harper-5800', 41.78854, -87.58881, 'CDOT Paving Crew 2', 2200, 'sq yd', '{"overlay":2200,"markings":1,"ada":2}'::jsonb, '2026-05-29', '2026-08-28', '2026-09-23', 112200, 107200, 4.2, 4, false, null),
  ('rh-2026-380', 'sidewalks', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79054, -87.5865, 'CDOT Sidewalk Crew 6', 1675, 'sq ft', '{"sidewalk":975,"ada":2}'::jsonb, '2026-07-18', '2026-09-09', '2026-09-29', 28200, 32300, 4.2, 4, false, null),
  ('rh-2026-381', 'streetlights', 'S Ellis Ave, 62nd–63rd', 'seg-ellis-6200', 41.78113, -87.60125, 'CDOT Electrical Crew 11', 1, 'lights', '{"lights":1,"poles":1}'::jsonb, '2026-08-08', '2026-09-22', '2026-09-30', 4100, 3600, 0.9, 1, false, null),
  ('rh-2026-382', 'streetlights', 'E 53rd St, Ellis–Greenwood', 'seg-53-ellis', 41.79895, -87.6004, 'CDOT Electrical Crew 3', 1, 'lights', '{"lights":1}'::jsonb, '2026-08-24', '2026-09-21', '2026-10-01', 4400, 3900, 1.1, 1, false, null),
  ('rh-2026-383', 'road', 'E 59th St, Ellis–Greenwood', 'seg-59-ellis', 41.78771, -87.60031, 'CDOT Paving Crew 2', 3150, 'sq yd', '{"overlay":3150,"markings":1,"ada":2}'::jsonb, '2026-08-04', '2026-09-14', '2026-10-01', 184700, 174300, 6.6, 6, true, '2026-10-11'),
  ('rh-2026-384', 'trees', 'E 53rd St, Harper–Lake Park', 'b-53rd-1500', 41.79936, -87.58812, 'Streets & San Forestry Crew 8', 12, 'trees', '{"removals":5,"plantings":7}'::jsonb, '2026-05-23', '2026-09-29', '2026-10-05', 17800, 15700, 1.6, 2, false, null),
  ('rh-2026-385', 'sidewalks', 'E 53rd St, Kimbark–Dorchester', 'b-53rd-kimbark-dorchester', 41.79974, -87.59305, 'CDOT Sidewalk Crew 6', 250, 'sq ft', '{"sidewalk":250}'::jsonb, '2026-07-16', '2026-09-21', '2026-10-05', 4300, 4700, 1.6, 2, false, null),
  ('rh-2026-386', 'sidewalks', 'S Kimbark Ave, 59th–60th', 'seg-kimbark-5900', 41.78687, -87.59489, 'CDOT Sidewalk Crew 6', 275, 'sq ft', '{"sidewalk":275}'::jsonb, '2026-06-10', '2026-09-22', '2026-10-05', 8100, 7400, 0.8, 1, false, null),
  ('rh-2026-387', 'sidewalks', 'S Stony Island Ave, 56th–59th', 'b-stony-5600', 41.79054, -87.58634, 'CDOT Sidewalk Crew 6', 1050, 'sq ft', '{"sidewalk":350,"ada":2}'::jsonb, '2026-07-18', '2026-09-25', '2026-10-12', 17400, 18400, 3.2, 3, true, '2026-10-17'),
  ('rh-2026-388', 'streetlights', 'S Blackstone Ave, 52nd–53rd', 'seg-blackstone-5200', 41.79944, -87.59036, 'CDOT Electrical Crew 7', 3, 'lights', '{"lights":3}'::jsonb, '2026-08-12', '2026-10-05', '2026-10-12', 14400, 13600, 1.8, 2, true, '2026-10-21'),
  ('rh-2026-389', 'streetlights', 'S Kimbark Ave, 57th–58th', 'seg-kimbark-5700', 41.79092, -87.59466, 'CDOT Electrical Crew 11', 6, 'lights', '{"lights":6}'::jsonb, '2026-07-30', '2026-09-29', '2026-10-14', 24900, 21800, 2.4, 2, true, '2026-10-20'),
  ('rh-2026-390', 'road', 'S Dorchester Ave, 55th–56th', 'seg-dorchester-5500', 41.79435, -87.5917, 'CDOT Pothole Crew 14', 8050, 'sq yd', '{"overlay":8050,"markings":4,"ada":8}'::jsonb, '2026-08-04', '2026-10-02', '2026-10-19', 467400, 497000, 9.1, 10, true, '2026-10-22'),
  ('rh-2026-391', 'road', 'S Kenwood Ave, 60th–61st', 'seg-kenwood-6000', 41.78522, -87.5934, 'CDOT Paving Crew 2', 2000, 'sq yd', '{"overlay":2000,"markings":1,"ada":2}'::jsonb, '2026-09-21', '2026-10-07', '2026-10-22', 127200, 114300, 3.4, 3, false, null),
  ('rh-2026-392', 'road', 'S Greenwood Ave, 54th–55th', 'seg-greenwood-5400', 41.79637, -87.59945, 'CDOT Pothole Crew 14', 2950, 'sq yd', '{"overlay":2950,"markings":1,"ada":2}'::jsonb, '2026-08-11', '2026-10-02', '2026-10-26', 171600, 159600, 4.7, 4, true, '2026-10-27'),
  ('rh-2026-393', 'road', 'S Woodlawn Ave, 53rd–54th', 'seg-woodlawn-5300', 41.798, -87.5962, 'CDOT Pothole Crew 14', 31, 'sq yd', '{"patch":1}'::jsonb, '2026-08-01', '2026-10-26', '2026-10-26', 1300, 1200, 0.9, 1, false, null),
  ('rh-2026-394', 'sidewalks', 'S Ellis Ave, 53rd–54th', 'seg-ellis-5300', 41.79788, -87.60126, 'CDOT Sidewalk Crew 1', 1050, 'sq ft', '{"sidewalk":350,"ada":2}'::jsonb, '2026-08-30', '2026-10-15', '2026-10-27', 18700, 16700, 3.5, 3, true, '2026-10-29'),
  ('rh-2026-395', 'streetlights', 'E 55th St, Ellis–Woodlawn', 'b-55th-ellis-woodlawn', 41.79488, -87.59832, 'CDOT Electrical Crew 7', 2, 'lights', '{"lights":2}'::jsonb, '2026-09-17', '2026-10-21', '2026-10-28', 5900, 6900, 1.1, 1, true, '2026-11-07'),
  ('rh-2026-396', 'road', 'S Woodlawn Ave, 58th–59th', 'b-woodlawn-5800', 41.78871, -87.59655, 'CDOT Pothole Crew 21', 74, 'sq yd', '{"patch":1}'::jsonb, '2026-07-16', '2026-10-26', '2026-10-28', 2600, 3000, 1, 1, true, '2026-10-31'),
  ('rh-2026-397', 'road', 'E 53rd St, Harper–Lake Park', 'b-53rd-1500', 41.79916, -87.58829, 'CDOT Pothole Crew 21', 43, 'sq yd', '{"patch":1}'::jsonb, '2026-08-01', '2026-10-30', '2026-10-30', 1600, 1700, 0.9, 1, false, null),
  ('rh-2026-398', 'road', 'S Ellis Ave, 62nd–63rd', 'seg-ellis-6200', 41.78115, -87.60119, 'CDOT Paving Crew 2', 68, 'sq yd', '{"patch":2}'::jsonb, '2026-08-08', '2026-10-27', '2026-10-30', 2600, 2700, 0.9, 1, false, null),
  ('rh-2026-399', 'road', 'E 53rd St, Harper–Lake Park', 'b-53rd-1500', 41.79991, -87.58807, 'CDOT Paving Crew 9', 159, 'sq yd', '{"patch":3}'::jsonb, '2026-10-13', '2026-10-29', '2026-11-02', 8500, 7700, 0.9, 1, true, '2026-11-03'),
  ('rh-2026-400', 'road', 'S Cottage Grove Ave, 51st–52nd', 'seg-cottage-grove-5100', 41.80134, -87.60662, 'CDOT Paving Crew 9', 47, 'sq yd', '{"patch":1}'::jsonb, '2026-07-23', '2026-11-04', '2026-11-09', 2300, 2000, 0.9, 1, false, null)
) as v(id, type, location, area_id, lat, lng, crew, size, size_unit, quantities,
       reported_on, started_on, completed_on, predicted_cost, actual_cost, predicted_days, actual_days,
       verified_by_residents, verified_on)
on conflict (id) do nothing;
