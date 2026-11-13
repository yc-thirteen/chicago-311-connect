-- =============================================================================
-- 005_tighten_demo.sql — remove public write access the app doesn't use
--
-- HOW TO APPLY: in Lovable chat: "Apply docs/sql/005_tighten_demo.sql as a database
-- migration, exactly as written." Requires 001–004.
--
-- WHY: the security scan flags public edits on the demo tables. 001/002 gave the
-- anonymous role insert + update on every table. The app's browser code only writes:
--   reports       insert (new reports and +1s)            — residents report anonymously
--   work_orders   insert + update (the 2027 plan cart)     — console has simulated sign-in
--   petition_signatures, verifications   insert only (004)
-- Everything the server writes (ai_calls, the priority-brief sentence on reports) uses the
-- service role, which RLS does not restrict.
--
-- WHAT IT DOES:
--   - reports: keep public insert, remove public update/delete.
--   - work_orders: unchanged (insert + update stay; needed until real staff auth).
--   - every other table: read-only for the public (no insert, update or delete).
--
-- REMAINING (intentional for the demo, PRODUCTION TO-DO): public insert on reports,
-- petition_signatures, verifications; public insert/update on work_orders; public read of
-- map data and the ai_calls log. Production: residents insert their own rows with auth;
-- only ward staff (role-scoped) write work_orders.
--
-- Safe to re-run.
-- =============================================================================

-- 1. reports: insert-only for the public
drop policy if exists "demo update reports" on public.reports;
revoke update, delete on public.reports from anon, authenticated;
grant select, insert on public.reports to anon, authenticated;

-- 2. Reference and console tables the browser never writes: read-only
do $$
declare t text;
begin
  foreach t in array array[
    'cities', 'request_types', 'report_events', 'petitions', 'blocks', 'unit_costs',
    'ward_budgets', 'assumptions', 'places', 'priority_weights', 'type_close_times',
    'weather_alerts'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "demo insert %1$s" on public.%1$I', t);
      execute format('drop policy if exists "demo update %1$s" on public.%1$I', t);
      execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
      execute format('grant select on public.%I to anon, authenticated', t);
    end if;
  end loop;
end $$;

-- 3. work_orders: the plan cart still needs public insert/update (no delete)
revoke delete on public.work_orders from anon, authenticated;
grant select, insert, update on public.work_orders to anon, authenticated;
