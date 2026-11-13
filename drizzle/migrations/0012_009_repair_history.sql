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
grant all on public.repair_history to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'repair_history'
  ) then
    alter publication supabase_realtime add table public.repair_history;
  end if;
end $$;