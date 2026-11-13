-- 005_tighten_demo.sql — remove public write access the app doesn't use (applied as written)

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