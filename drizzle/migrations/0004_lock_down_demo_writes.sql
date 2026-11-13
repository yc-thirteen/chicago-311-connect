-- Reference tables: read-only for the public; only server code (service role) can change them.
DROP POLICY IF EXISTS "demo insert type_close_times" ON public.type_close_times;
DROP POLICY IF EXISTS "demo update type_close_times" ON public.type_close_times;
REVOKE INSERT, UPDATE, DELETE ON public.type_close_times FROM anon, authenticated;
DROP POLICY IF EXISTS "demo insert request_types" ON public.request_types;
DROP POLICY IF EXISTS "demo update request_types" ON public.request_types;
REVOKE INSERT, UPDATE, DELETE ON public.request_types FROM anon, authenticated;
DROP POLICY IF EXISTS "demo insert unit_costs" ON public.unit_costs;
DROP POLICY IF EXISTS "demo update unit_costs" ON public.unit_costs;
REVOKE INSERT, UPDATE, DELETE ON public.unit_costs FROM anon, authenticated;
DROP POLICY IF EXISTS "demo insert ward_budgets" ON public.ward_budgets;
DROP POLICY IF EXISTS "demo update ward_budgets" ON public.ward_budgets;
REVOKE INSERT, UPDATE, DELETE ON public.ward_budgets FROM anon, authenticated;
DROP POLICY IF EXISTS "demo insert report_events" ON public.report_events;
DROP POLICY IF EXISTS "demo update report_events" ON public.report_events;
REVOKE INSERT, UPDATE, DELETE ON public.report_events FROM anon, authenticated;

-- Reports: residents may only add new demo reports with sane values; no public edits.
DROP POLICY IF EXISTS "demo update reports" ON public.reports;
DROP POLICY IF EXISTS "demo insert reports" ON public.reports;
REVOKE UPDATE, DELETE ON public.reports FROM anon, authenticated;
CREATE POLICY "residents add demo reports" ON public.reports
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    is_demo = true
    AND city_id = 'chicago'
    AND source IN ('photo','voice','shortcut')
    AND (status = 'reported' OR parent_id IS NOT NULL)
    AND priority_brief IS NULL AND priority_brief_hash IS NULL
    AND city_sr_number IS NULL
    AND coalesce(plus_ones,0) = 0 AND coalesce(neighbors,0) = 0
    AND lat BETWEEN 41.6 AND 42.1 AND lng BETWEEN -87.95 AND -87.5
    AND length(category) <= 64
    AND coalesce(length(title),0) <= 200
    AND coalesce(length(address),0) <= 300
    AND coalesce(length(crew_note),0) <= 1000
    AND coalesce(length(photo_url),0) <= 2048
  );

-- Verifications: insert-only, tied to a real report and validated.
DROP POLICY IF EXISTS "demo insert verifications" ON public.verifications;
CREATE POLICY "residents add verifications" ON public.verifications
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    report_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.reports r WHERE r.id = report_id)
    AND verdict IN ('fixed','still_broken')
    AND length(photo_url) BETWEEN 1 AND 2048
    AND coalesce(length(device_id),0) <= 128
  );

-- AI call log: no public access to raw rows; expose only per-report counts.
DROP POLICY IF EXISTS "demo read ai_calls" ON public.ai_calls;
REVOKE ALL ON public.ai_calls FROM anon, authenticated;
GRANT ALL ON public.ai_calls TO service_role;
CREATE OR REPLACE VIEW public.ai_call_stats AS
  SELECT report_id, fn, ok, ms FROM public.ai_calls WHERE report_id IS NOT NULL;
GRANT SELECT ON public.ai_call_stats TO anon, authenticated, service_role;