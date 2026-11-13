-- =============================================================================
-- 004_privacy.sql — close public read access to personal data
--
-- HOW TO APPLY: in Lovable chat, ask: "Apply docs/sql/004_privacy.sql as a database
-- migration, exactly as written." Requires 001_reports.sql and 002_priority.sql.
--
-- WHY: Lovable's security scan flagged exposed personal data. 001 gave the anonymous
-- role read access to every table for the demo. Two tables hold personal data the app
-- never reads from the browser:
--   petition_signatures  display_name + device_id (who signed)
--   verifications        device_id + lat/lng (where a person stood when taking a photo)
--
-- WHAT IT DOES:
--   - Anonymous and signed-in users can still ADD a signature or a verification
--     (insert), but can no longer read, update or delete anyone's rows.
--   - Public aggregate views expose only counts, never names, device ids or locations:
--       petition_counts       (petition_id, signatures)
--       verification_counts   (report_id, verdict, devices)
--   - report_priority (002) counts verifications as the caller, so it now runs as the
--     view owner instead (security_invoker = false); it only returns aggregates.
--   - ai_calls: the browser may read counts; only the server (service role) writes.
--
-- WHAT IT DOES NOT CHANGE: reports, work_orders, blocks, places and the other public
-- map data stay readable; the app's queries are unaffected.
--
-- Safe to re-run.
-- =============================================================================

-- 1. petition_signatures: insert-only for the public -----------------------------
alter table public.petition_signatures enable row level security;
drop policy if exists "demo read petition_signatures" on public.petition_signatures;
drop policy if exists "demo update petition_signatures" on public.petition_signatures;
drop policy if exists "demo insert petition_signatures" on public.petition_signatures;
create policy "demo insert petition_signatures" on public.petition_signatures
  for insert to anon, authenticated with check (true);
revoke select, update, delete on public.petition_signatures from anon, authenticated;
grant insert on public.petition_signatures to anon, authenticated;

-- 2. verifications: insert-only for the public ------------------------------------
alter table public.verifications enable row level security;
drop policy if exists "demo read verifications" on public.verifications;
drop policy if exists "demo update verifications" on public.verifications;
drop policy if exists "demo insert verifications" on public.verifications;
create policy "demo insert verifications" on public.verifications
  for insert to anon, authenticated with check (true);
revoke select, update, delete on public.verifications from anon, authenticated;
grant insert on public.verifications to anon, authenticated;

-- 3. Count-only public views ------------------------------------------------------
create or replace view public.petition_counts as
  select petition_id, count(*)::int as signatures
  from public.petition_signatures
  group by petition_id;

create or replace view public.verification_counts as
  select report_id, verdict, count(distinct device_id)::int as devices
  from public.verifications
  group by report_id, verdict;

grant select on public.petition_counts, public.verification_counts to anon, authenticated;

-- 4. report_priority reads verifications; run it as the owner so the counts still work.
--    It returns only scores, counts and reason strings (no device ids or locations).
alter view public.report_priority set (security_invoker = false);
grant select on public.report_priority to anon, authenticated;

-- 5. ai_calls: public read of the log (no personal data), server-only writes -------
drop policy if exists "demo insert ai_calls" on public.ai_calls;
drop policy if exists "demo update ai_calls" on public.ai_calls;
revoke insert, update, delete on public.ai_calls from anon, authenticated;
grant select on public.ai_calls to anon, authenticated;
