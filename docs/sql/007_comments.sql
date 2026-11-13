-- =============================================================================
-- 007_comments.sql — the conversation under every report (neighbor comments, verifications,
-- "I'm on this too" events, official City replies) + the hero thread seed + realtime
--
-- HOW TO APPLY: in Lovable chat: "Apply docs/sql/007_comments.sql as a database migration,
-- exactly as written." Requires 001–006 (reports with demo_key).
--
-- WHAT IT CREATES
--   table     comments (id, report_id, kind, author_display, body, photo_urls, verdict, ai_label,
--             is_official, notify_all, flagged, is_demo, demo_key, created_at)
--             notify_all = "Notify everyone on this report" on an official reply (the console's
--             checkbox is on by default and the server function sends true; the column default is
--             false so neighbor rows never carry it):
--             every device that reported, +1'd, voted on or commented on the report gets an
--             in-app update (marker badge + "Update from the City" banner). No email or SMS.
--   function  fix311_comment_photos_ok(text[])  CHECK helper for photo_urls
--             flag_comment(comment_id uuid)     SECURITY DEFINER: only sets flagged = true
--   realtime  comments added to supabase_realtime (new messages show in both apps live)
--   seed      the hero pothole thread (report demo_key 'm1', S Woodlawn Ave & E 58th St):
--             8 rows, is_demo = true, demo_key m1-c1 … m1-c8 (same rows as src/lib/thread-seed.ts)
--
-- SECURITY (RLS on)
--   - anon/authenticated may SELECT every row (the thread is public, like the map) and INSERT
--     only rows with is_official = false, notify_all = false, flagged = false, is_demo = true, demo_key null,
--     kind comment/verification/join, a "First L." display name (or 'A neighbor'), and a
--     created_at within 5 minutes of now. No UPDATE, no DELETE.
--   - CHECKs on every row: body ≤ 500 characters, no links (http(s)://, www., bare domains),
--     at most 2 photos, each a demo photo key or a small JPEG data URL; official rows are
--     exactly the official replies.
--   - Flagging goes through flag_comment(), which can only set flagged = true on a
--     non-official row. Official City replies are inserted by the server function
--     src/server-fns/comments.functions.ts with the service role.
--   - No personal data: first name + last initial only; no device ids, no locations (photos are
--     re-encoded in the browser, which strips EXIF/GPS).
--
-- PRODUCTION TO-DO: real staff auth for official replies; rate limits per device; ai_label on
-- verification rows is client-supplied (move thread writes for verifications into verify-photo).
--
-- Safe to re-run.
-- =============================================================================

-- 1. Photo check helper -------------------------------------------------------------
create or replace function public.fix311_comment_photos_ok(photos text[])
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(cardinality(photos), 0) <= 2
    and not exists (
      select 1 from unnest(coalesce(photos, '{}'::text[])) as p
      where not (
        p ~ '^demo:[A-Za-z0-9]{1,40}$'
        or (p like 'data:image/jpeg;base64,%' and char_length(p) <= 300000)
      )
    );
$$;

-- 2. Table ---------------------------------------------------------------------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  kind text not null,
  author_display text not null,
  body text not null default '',
  photo_urls text[] not null default '{}'::text[],
  verdict text,
  ai_label text,
  is_official boolean not null default false,
  notify_all boolean not null default false,
  flagged boolean not null default false,
  is_demo boolean not null default false,
  demo_key text unique,
  created_at timestamptz not null default now()
);

-- Re-run safety (an earlier draft of this file had no notify_all column).
alter table public.comments add column if not exists notify_all boolean not null default false;

create index if not exists comments_report_created_idx on public.comments (report_id, created_at);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'comments_kind_check') then
    alter table public.comments add constraint comments_kind_check
      check (kind in ('comment', 'verification', 'official_reply', 'join'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'comments_body_len') then
    alter table public.comments add constraint comments_body_len check (char_length(body) <= 500);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'comments_body_no_links') then
    alter table public.comments add constraint comments_body_no_links check (
      body !~* '(https?://|www\.)'
      and body !~* '[a-z0-9][a-z0-9-]*\.(com|net|org|info|biz|io|co|us|me|ly|app|dev|xyz|site|online|link|club|top|shop|gov|edu|tv|gg|ai|ru|cn|uk|ca|de)\y'
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'comments_author_len') then
    alter table public.comments add constraint comments_author_len
      check (char_length(author_display) between 1 and 40);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'comments_verdict_check') then
    alter table public.comments add constraint comments_verdict_check check (
      (verdict is null or verdict in ('fixed', 'still_broken'))
      and (verdict is null or kind = 'verification')
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'comments_ai_label_check') then
    alter table public.comments add constraint comments_ai_label_check check (
      ai_label is null
      or (char_length(ai_label) <= 80 and ai_label !~* '(https?://|www\.)' and kind = 'verification')
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'comments_photos_check') then
    alter table public.comments add constraint comments_photos_check
      check (public.fix311_comment_photos_ok(photo_urls));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'comments_official_is_reply') then
    alter table public.comments add constraint comments_official_is_reply
      check (is_official = (kind = 'official_reply'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'comments_notify_official_only') then
    alter table public.comments add constraint comments_notify_official_only
      check (not notify_all or is_official);
  end if;
end $$;

-- 3. RLS: public read; public insert of neighbor rows only ---------------------------
alter table public.comments enable row level security;

drop policy if exists "public read comments" on public.comments;
create policy "public read comments" on public.comments
  for select to anon, authenticated
  using (true);

drop policy if exists "neighbors add demo comments" on public.comments;
create policy "neighbors add demo comments" on public.comments
  for insert to anon, authenticated
  with check (
    is_official = false
    and notify_all = false
    and flagged = false
    and is_demo = true
    and demo_key is null
    and kind in ('comment', 'verification', 'join')
    and (
      author_display = 'A neighbor'
      or author_display ~ '^[[:alpha:]][[:alpha:]'' -]{0,29} [[:alpha:]]\.$'
    )
    and created_at between now() - interval '5 minutes' and now() + interval '5 minutes'
  );

revoke update, delete, truncate on public.comments from anon, authenticated;
grant select, insert on public.comments to anon, authenticated;

-- 4. Flag for the City to review (the only change the public can make) ---------
create or replace function public.flag_comment(comment_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.comments
  set flagged = true
  where id = comment_id and is_official = false;
$$;

revoke all on function public.flag_comment(uuid) from public;
grant execute on function public.flag_comment(uuid) to anon, authenticated;

-- 5. Realtime --------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'comments'
  ) then
    alter publication supabase_realtime add table public.comments;
  end if;
end $$;

-- 6. Seed: the hero thread (S Woodlawn Ave & E 58th St, report demo_key 'm1') ----------
-- Fictional neighbors, demo photos (public/demo/), Chicago time. Shown with a "Simulated" tag.
-- Official replies are authored "City of Chicago".
insert into public.comments
  (report_id, kind, author_display, body, photo_urls, verdict, ai_label, is_official, notify_all, flagged, is_demo, demo_key, created_at)
select r.id, s.kind, s.author_display, s.body, s.photo_urls, s.verdict, s.ai_label,
       s.kind = 'official_reply', s.kind = 'official_reply', false, true, s.demo_key, s.created_at
from public.reports r
cross join (values
  ('m1-c1', 'comment', 'Dev P.',
   'Same one from the bike lane side. My front wheel dropped right into it.',
   array['demo:neighbor1']::text[], null::text, null::text, timestamptz '2026-10-20 18:10:00-05'),
  ('m1-c2', 'comment', 'Luis G.',
   'Watched two cars swerve into the oncoming lane to miss it this morning.',
   array['demo:neighbor3']::text[], null, null, timestamptz '2026-10-22 08:05:00-05'),
  ('m1-c3', 'comment', 'Grace O.',
   'Worse after last night''s rain. The edge broke off and it''s deeper now.',
   '{}'::text[], null, null, timestamptz '2026-10-24 07:30:00-05'),
  ('m1-c4', 'official_reply', 'City of Chicago',
   'Thanks, everyone. CDOT has this on the patch list. Crew assigned for Oct 28.',
   '{}'::text[], null, null, timestamptz '2026-10-26 10:12:00-05'),
  ('m1-c5', 'join', 'Priya N.',
   '8 neighbors now',
   '{}'::text[], null, null, timestamptz '2026-10-30 19:20:00-05'),
  ('m1-c6', 'verification', 'Sam K.',
   'The patch is already gone. Same hole.',
   array['demo:neighbor2']::text[], 'still_broken', 'pothole still visible', timestamptz '2026-11-03 07:55:00-06'),
  ('m1-c7', 'verification', 'Ana T.',
   'Still there a week after the City closed it.',
   array['demo:tilePothole']::text[], 'still_broken', 'pothole still visible', timestamptz '2026-11-08 17:40:00-06'),
  ('m1-c8', 'official_reply', 'City of Chicago',
   'Sending a crew back. Added to the 2027 resurfacing plan.',
   '{}'::text[], null, null, timestamptz '2026-11-10 11:05:00-06')
) as s(demo_key, kind, author_display, body, photo_urls, verdict, ai_label, created_at)
where r.demo_key = 'm1'
on conflict (demo_key) do update set
  report_id = excluded.report_id,
  kind = excluded.kind,
  author_display = excluded.author_display,
  body = excluded.body,
  photo_urls = excluded.photo_urls,
  verdict = excluded.verdict,
  ai_label = excluded.ai_label,
  is_official = excluded.is_official,
  notify_all = excluded.notify_all,
  flagged = false,
  is_demo = true,
  created_at = excluded.created_at;

-- RESET before judging (removes test messages, keeps the seed):
--   delete from public.comments where is_demo = true and demo_key is null;
