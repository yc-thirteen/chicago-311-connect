-- =============================================================================
-- 008_verify_no_photo.sql — let a neighbor vote "Still broken" / "It's fixed" without a photo
--
-- HOW TO APPLY: in Lovable chat: "Apply docs/sql/008_verify_no_photo.sql as a database
-- migration, exactly as written." Requires 001–006.
--
-- WHY: the verify confirm sheet offers "Take photo", "Use demo photo" and "Confirm without
-- photo". public.verifications.photo_url is NOT NULL (001), so a no-photo vote can't be saved.
-- Until this file is applied the app counts no-photo votes on the device only
-- (DB_FEATURES.verifyWithoutPhoto = "auto" in src/lib/config.ts); nothing breaks.
--
-- WHAT IT DOES:
--   - verifications.photo_url: drop NOT NULL (null = "No photo").
--   - verifications.has_photo: generated column (photo_url is not null), for counts.
--   - verifications.is_demo: default true (every app-created row is demo data; one query
--     resets the shared database before judging).
--   - verification_counts view: adds photo_devices (distinct devices that voted WITH a photo).
--     SPEC §4.4's "disputed" rule counts photos only, so read photo_devices for it.
--
-- PRIVACY (004/005 unchanged): the public can still only INSERT verifications, never read,
-- update or delete them. The view returns counts only (no device ids, no locations).
--
-- Safe to re-run.
-- =============================================================================

-- 1. No-photo votes -----------------------------------------------------------------
alter table public.verifications alter column photo_url drop not null;

alter table public.verifications
  add column if not exists has_photo boolean generated always as (photo_url is not null) stored;

alter table public.verifications add column if not exists is_demo boolean not null default true;

-- 2. Count-only view, now with photo-backed votes -----------------------------------
--    (photo_devices is appended at the end, so create or replace keeps the view and its grants)
create or replace view public.verification_counts as
  select
    report_id,
    verdict,
    count(distinct device_id)::int as devices,
    count(distinct device_id) filter (where photo_url is not null)::int as photo_devices
  from public.verifications
  group by report_id, verdict;

grant select on public.verification_counts to anon, authenticated;

-- 3. Re-assert 004: insert-only for the public --------------------------------------
alter table public.verifications enable row level security;
drop policy if exists "demo insert verifications" on public.verifications;
create policy "demo insert verifications" on public.verifications
  for insert to anon, authenticated with check (true);
revoke select, update, delete on public.verifications from anon, authenticated;
grant insert on public.verifications to anon, authenticated;
