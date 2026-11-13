-- =============================================================================
-- 010_city_reports.sql — saved yearly AI summaries for the Government Console "City Report" tab
--
-- HOW TO APPLY: in Lovable chat: "Apply docs/sql/010_city_reports.sql as a database migration,
-- exactly as written." Independent of 009 (the repair history lives in the app for now).
--
-- WHAT IT CREATES
--   table  city_reports (city_id, year, stats_hash, overview, recommendations, model, created_at,
--          is_demo). One row per city and year: Claude writes the summary once (staff click), the
--          server saves it here, and every later visit reuses it while stats_hash (a hash of the
--          aggregates the model saw) is unchanged.
--
-- SECURITY (RLS on, no policies for anon/authenticated)
--   Only the server function src/server-fns/city-report.functions.ts reads and writes, with the
--   service role. The browser never touches this table directly.
--   CHECKs keep rows small: overview <= 1,100 characters, exactly 3 recommendations.
--
-- Safe to re-run.
-- =============================================================================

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
