create table if not exists public.city_reports (
  city_id text not null default 'chicago',
  year int not null check (year between 2000 and 2100),
  stats_hash text not null check (char_length(stats_hash) <= 32),
  overview text not null check (char_length(overview) between 1 and 1100),
  recommendations jsonb not null
    check (jsonb_typeof(recommendations) = 'array' and jsonb_array_length(recommendations) = 3),
  model text,
  created_at timestamptz not null default now(),
  is_demo boolean not null default true,
  primary key (city_id, year)
);
alter table public.city_reports enable row level security;
revoke all on public.city_reports from anon, authenticated;
grant select, insert, update on public.city_reports to service_role;