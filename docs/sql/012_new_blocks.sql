-- Fix311 — 012_new_blocks.sql: the 5 repair projects added in src/lib/blocks.ts (Phase 2b)
--
-- HOW TO APPLY: in Lovable chat: "Apply docs/sql/012_new_blocks.sql as a database migration,
-- exactly as written." Requires 001_reports.sql. Safe to re-run (upsert on id).
--
-- WHY: the Government Console writes one work_orders row per block (AI drafts and the repair
-- schedule). work_orders.block_id references public.blocks(id), so the console's writes for these
-- 5 blocks fail with 409 work_orders_block_id_fkey until they exist. The app skips those writes
-- quietly until then (src/lib/drafts.ts, src/lib/plan-store.ts); nothing breaks.
--
-- WHAT IT DOES: inserts (or refreshes) the 5 blocks. Columns match 001/003:
--   id, ward (= AREA_ID in src/lib/config.ts, the legacy pilot-area id), name, bbox, residents.
-- Geometry and resident counts are Simulated demo data, same as the blocks in 001/003.
-- public.blocks has no is_demo column (it is reference data, not user data).

insert into public.blocks (id, ward, name, min_lng, min_lat, max_lng, max_lat, residents) values
  ('b-60th-ellis-woodlawn', 5, 'E 60th St, Ellis to Woodlawn',  -87.6012,  41.7858, -87.5964,  41.7861, 450),
  ('b-harper-5600',         5, 'S Harper Ave, 5600 block',      -87.5895,  41.7915, -87.5885,  41.7933, 340),
  ('b-dorchester-5400',     5, 'S Dorchester Ave, 5400 block',  -87.59225, 41.7957, -87.59125, 41.7979, 260),
  ('b-blackstone-5400',     5, 'S Blackstone Ave, 5400 block',  -87.5909,  41.7957, -87.5899,  41.7979, 220),
  ('b-kimbark-5600',        5, 'S Kimbark Ave, 5600 block',     -87.5954,  41.7916, -87.5942,  41.7932, 300)
on conflict (id) do update set
  ward = excluded.ward,
  name = excluded.name,
  min_lng = excluded.min_lng,
  min_lat = excluded.min_lat,
  max_lng = excluded.max_lng,
  max_lat = excluded.max_lat,
  residents = excluded.residents;

-- Grants (re-asserted so this file stands alone; same as 003).
grant select, insert, update on public.blocks to anon, authenticated;
grant all on public.blocks to service_role;
