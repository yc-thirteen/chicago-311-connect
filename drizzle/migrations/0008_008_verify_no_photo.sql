alter table public.verifications alter column photo_url drop not null;
alter table public.verifications
  add column if not exists has_photo boolean generated always as (photo_url is not null) stored;
alter table public.verifications add column if not exists is_demo boolean not null default true;
create or replace view public.verification_counts as
  select
    report_id,
    verdict,
    count(distinct device_id)::int as devices,
    count(distinct device_id) filter (where photo_url is not null)::int as photo_devices
  from public.verifications
  group by report_id, verdict;
grant select on public.verification_counts to anon, authenticated;
alter table public.verifications enable row level security;
drop policy if exists "demo insert verifications" on public.verifications;
create policy "demo insert verifications" on public.verifications
  for insert to anon, authenticated with check (true);
revoke select, update, delete on public.verifications from anon, authenticated;
grant insert on public.verifications to anon, authenticated;