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
alter view public.report_priority set (security_invoker = false);
grant select on public.report_priority to anon, authenticated;

-- 5. ai_calls: public read of the log (no personal data), server-only writes -------
drop policy if exists "demo insert ai_calls" on public.ai_calls;
drop policy if exists "demo update ai_calls" on public.ai_calls;
revoke insert, update, delete on public.ai_calls from anon, authenticated;
grant select on public.ai_calls to anon, authenticated;