-- Fix311 — 003_plan.sql: the 2027 plan "cart" (SPEC §7.3b, §7.4)
--
-- HOW TO APPLY: paste this whole file into Lovable chat ("Run this SQL migration") AFTER
-- 001_reports.sql (and 002_priority.sql if you use it). Safe to re-run: every statement is guarded.
--
-- WHAT IT DOES
--   work_orders   one row per block: status 'draft' | 'in_plan' | 'published', sort_order,
--                 variant ('full' | 'patch'), scheduled_label ("May 2027"), reports_hash (drafts are
--                 regenerated only when a block's reports change), published_at. Unique per block_id
--                 so the app can upsert. Realtime is already on (001) — enables the two-tab demo.
--   ward_budgets  published_at for the plan.
--   blocks        the corridor blocks the console added (Simulated), so work_orders FKs resolve.
--   views         ward_plan_totals: planned / left per ward, for checks.
-- PRODUCTION TO-DO: the demo RLS policies from 001 are permissive (anon read/insert/update).

-- 1. work_orders columns ------------------------------------------------------------------------
alter table public.work_orders add column if not exists sort_order int default 0;
alter table public.work_orders add column if not exists variant text default 'full';
alter table public.work_orders add column if not exists scheduled_label text;
alter table public.work_orders add column if not exists reports_hash text;
alter table public.work_orders add column if not exists published_at timestamptz;
alter table public.work_orders add column if not exists updated_at timestamptz default now();

-- Old statuses from the earlier fund-and-publish flow map onto the cart.
update public.work_orders set status = 'in_plan' where status in ('funded', 'scheduled');
update public.work_orders set status = 'draft' where status is null or status not in ('draft', 'in_plan', 'published', 'done');

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'work_orders_status_check') then
    alter table public.work_orders
      add constraint work_orders_status_check check (status in ('draft', 'in_plan', 'published', 'done'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'work_orders_variant_check') then
    alter table public.work_orders
      add constraint work_orders_variant_check check (variant in ('full', 'patch'));
  end if;
end $$;

-- One work order per block (the app upserts on block_id). Keep the newest row if duplicates exist.
delete from public.work_orders w
using public.work_orders newer
where w.block_id = newer.block_id
  and w.ctid < newer.ctid;
create unique index if not exists work_orders_block_id_key on public.work_orders (block_id);
create index if not exists work_orders_ward_status_idx on public.work_orders (ward, status, sort_order);

create or replace function public.touch_work_orders() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists work_orders_touch on public.work_orders;
create trigger work_orders_touch before update on public.work_orders
  for each row execute function public.touch_work_orders();

-- 2. ward_budgets -------------------------------------------------------------------------------
alter table public.ward_budgets add column if not exists published_at timestamptz;

-- 3. Corridor blocks added by the console (Simulated) ------------------------------------------
insert into public.blocks (id, ward, name, min_lng, min_lat, max_lng, max_lat, residents) values
  ('b-55th-ellis-woodlawn',       5, 'E 55th St, Ellis to Woodlawn',     -87.6004, 41.7949,  -87.5966, 41.7955, 900),
  ('b-kimbark-5400',              5, 'S Kimbark Ave, 5400 block',        -87.5955, 41.7953,  -87.5941, 41.7981, 260),
  ('b-53rd-kimbark-dorchester',   5, 'E 53rd St, Kimbark to Dorchester', -87.5947, 41.7992,  -87.5917, 41.7999, 1150),
  ('b-blackstone-5600',           5, 'S Blackstone Ave, 5600 block',     -87.5906, 41.7916,  -87.5898, 41.7931, 310),
  ('b-59th-ellis-university',     5, 'E 59th St, Ellis to University',   -87.6012, 41.78795, -87.5983, 41.7884, 380),
  ('b-stony-5600',                5, 'S Stony Island Ave, 56th to 59th', -87.5872, 41.788,   -87.5858, 41.7931, 700)
on conflict (id) do nothing;

-- 4. Realtime: work_orders is published in 001; make sure updates carry the full row.
alter table public.work_orders replica identity full;

-- 5. Plan totals (for checks and a future server-side "Publish" guard) -------------------------
create or replace view public.ward_plan_totals as
select
  b.ward,
  b.year,
  b.menu_total,
  coalesce(sum(w.estimate_total) filter (where w.status in ('in_plan', 'published')), 0) as planned,
  b.menu_total - coalesce(sum(w.estimate_total) filter (where w.status in ('in_plan', 'published')), 0) as remaining,
  count(w.*) filter (where w.status in ('in_plan', 'published')) as items,
  count(w.*) filter (where w.status = 'published') as published_items
from public.ward_budgets b
left join public.work_orders w on w.ward = b.ward
where b.year = 2027
group by b.ward, b.year, b.menu_total;

-- 6. Grants (Lovable pattern from 001/002: the Data API needs explicit privileges; RLS alone is not
--    enough). New columns inherit table privileges; re-assert them so this file stands alone.
do $$
declare t text;
begin
  foreach t in array array['work_orders','ward_budgets','blocks']
  loop
    execute format('grant select, insert, update on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant select on public.ward_plan_totals to anon, authenticated;
grant all on public.ward_plan_totals to service_role;
grant execute on function public.touch_work_orders() to anon, authenticated, service_role;

-- Sanity: planning never needs AI. Drafts are written once per block (status 'draft', reports_hash);
-- count AI calls per report with the ai_calls table from 002_priority.sql.
