alter table public.priority_weights add column if not exists severity numeric not null default 25;
alter table public.priority_weights add column if not exists reports  numeric not null default 20;
alter table public.priority_weights add column if not exists waiting  numeric not null default 15;
alter table public.priority_weights add column if not exists safety   numeric not null default 20;
alter table public.priority_weights add column if not exists petition numeric not null default 10;
alter table public.priority_weights add column if not exists disputed numeric not null default 10;
create or replace view public.report_priority with (security_invoker = false) as
with base as (
  select
    r.*,
    extract(epoch from (now() - r.created_at)) / 86400.0 as days_open,
    tct.median_days as typical_days,
    greatest(coalesce(r.neighbors, 0), 1 + coalesce(r.plus_ones, 0)) as neighbor_count,
    (select count(*) from public.petition_signatures ps join public.petitions p on p.id = ps.petition_id
      where p.report_id = r.id) as signatures,
    (select count(distinct v.device_id) from public.verifications v
      where v.report_id = r.id and v.verdict = 'still_broken') as still_broken,
    exists (select 1 from public.weather_alerts wa
      where wa.expires_at > now() and coalesce(wa.starts_at, now()) <= now()) as alert_active,
    (select max(case pl.kind when 'school' then 1.0 when 'park' then 0.8 else 0.7 end) from public.places pl
      where public.fix311_distance_m(r.lat, r.lng, pl.lat, pl.lng) <= 150) as place_weight,
    (select pl.label from public.places pl
      where public.fix311_distance_m(r.lat, r.lng, pl.lat, pl.lng) <= 150
      order by case pl.kind when 'school' then 0 when 'park' then 1 else 2 end,
        public.fix311_distance_m(r.lat, r.lng, pl.lat, pl.lng) limit 1) as near_place,
    coalesce(pw.severity, 25) as w_severity, coalesce(pw.reports, 20) as w_reports, coalesce(pw.waiting, 15) as w_waiting,
    coalesce(pw.safety, 20) as w_safety, coalesce(pw.petition, 10) as w_petition, coalesce(pw.disputed, 10) as w_disputed
  from public.reports r
  left join public.type_close_times tct on tct.sr_type = r.sr_type
  left join public.priority_weights pw on pw.ward = r.ward
  where r.status <> 'verified_fixed' and r.parent_id is null and r.kind is distinct from 'road_work'
),
sig as (
  select b.*,
    coalesce(b.place_weight, 0) as s_place,
    case when b.category = 'streetlight' and b.hazard_to = 'pedestrians' then 0.9 else 0 end as s_dark,
    case when b.hazard_to = 'bikes' then 0.8 else 0 end as s_bike,
    least(1.0, greatest(0.0, coalesce(b.safety_score::numeric, 0))) as s_ai
  from base b
),
comp as (
  select s.*,
    least(1.0, coalesce(s.severity, 0) / 5.0) as c_severity,
    least(1.0, ln(1 + greatest(s.neighbor_count, 1)) / ln(21.0)) as c_reports,
    least(1.0, greatest(s.days_open, 0) / 60.0) as c_waiting,
    greatest(s.s_place, s.s_dark, s.s_bike, s.s_ai) as c_safety,
    least(1.0, s.signatures / 8.0) as c_petition,
    case when s.status = 'disputed' or (s.status = 'city_complete' and s.still_broken > 0) then 1.0 else 0.0 end as c_disputed,
    (greatest(s.w_severity,0) + greatest(s.w_reports,0) + greatest(s.w_waiting,0) + greatest(s.w_safety,0)
      + greatest(s.w_petition,0) + greatest(s.w_disputed,0)) as w_total
  from sig s
),
pts as (
  select c.*,
    case when c.w_total > 0 then 100.0 / c.w_total else 0 end as k,
    case
      when c.s_place > 0 and c.s_place >= greatest(c.s_dark, c.s_bike, c.s_ai) then
        case when c.s_place = 1.0 then 'School zone: ' || coalesce(c.near_place, 'a school') else 'Near ' || coalesce(c.near_place, 'a park') end
      when c.s_dark > 0 and c.s_dark >= greatest(c.s_bike, c.s_ai) then 'Dark crosswalk'
      when c.s_bike > 0 and c.s_bike >= c.s_ai then 'Bike lane'
      when c.s_ai > 0 then
        case when c.s_ai >= 0.75 then 'High' when c.s_ai >= 0.4 then 'Moderate' else 'Low' end || ' risk in the AI safety check'
      else null
    end as safety_detail,
    (c.s_ai > 0 and c.s_ai > greatest(c.s_place, c.s_dark, c.s_bike)) as safety_is_ai
  from comp c
),
scored as (
  select p.*,
    p.k * greatest(p.w_severity,0) * p.c_severity as p_severity,
    p.k * greatest(p.w_reports,0) * p.c_reports as p_reports,
    p.k * greatest(p.w_waiting,0) * p.c_waiting as p_waiting,
    p.k * greatest(p.w_safety,0) * p.c_safety as p_safety,
    p.k * greatest(p.w_petition,0) * p.c_petition as p_petition,
    p.k * greatest(p.w_disputed,0) * p.c_disputed as p_disputed
  from pts p
),
final as (
  select s.*,
    round((s.p_severity + s.p_reports + s.p_waiting + s.p_safety + s.p_petition + s.p_disputed)::numeric)::int as total
  from scored s
)
select
  s.id as report_id,
  s.demo_key,
  s.ward,
  s.category,
  s.status,
  s.title,
  s.address,
  s.lat,
  s.lng,
  s.severity,
  s.hazard_to,
  s.sr_type,
  round(s.days_open::numeric, 2) as days_open,
  s.typical_days,
  s.neighbor_count as neighbors,
  s.signatures,
  s.still_broken,
  s.near_place,
  s.alert_active,
  jsonb_build_object('severity', s.c_severity, 'reports', s.c_reports, 'waiting', s.c_waiting,
    'safety', s.c_safety, 'petition', s.c_petition, 'disputed', s.c_disputed) as components,
  jsonb_build_object('severity', round(s.p_severity::numeric, 1), 'reports', round(s.p_reports::numeric, 1),
    'waiting', round(s.p_waiting::numeric, 1), 'safety', round(s.p_safety::numeric, 1),
    'petition', round(s.p_petition::numeric, 1), 'disputed', round(s.p_disputed::numeric, 1)) as points,
  s.total as score,
  s.total >= 70 as urgent,
  case when s.total >= 70 then '["Score 70 or more"]'::jsonb else '[]'::jsonb end as urgent_rules,
  coalesce((
    select jsonb_agg(jsonb_build_object('component', x.component, 'points', round(x.raw::numeric, 1),
      'text', x.txt, 'detail', x.detail, 'source', x.source, 'source_label', x.source_label, 'ai', x.ai)
      order by x.raw desc, x.ord)
    from (values
      ('severity', s.p_severity, 1, 'ai_photo', 'AI read the photo', true,
        case when coalesce(s.severity,0) >= 4 then 'Severe damage in photos'
             when coalesce(s.severity,0) >= 3 then 'Moderate damage in photos'
             else 'Minor damage in photos' end,
        'Severity ' || public.fix311_n(coalesce(s.severity,0)) || ' of 5'),
      ('reports', s.p_reports, 2, 'city_data', 'Residents + City of Chicago data', false,
        public.fix311_n(greatest(s.neighbor_count, 1)) || case when greatest(s.neighbor_count, 1) = 1 then ' report' else ' reports' end,
        'Residents and City records'),
      ('waiting', s.p_waiting, 3, 'city_data', 'City of Chicago data', false,
        case when s.days_open < 1
          then 'Waiting ' || public.fix311_n(greatest(1, round(s.days_open::numeric * 24)))
            || case when greatest(1, round(s.days_open::numeric * 24)) = 1 then ' hour' else ' hours' end
          else 'Waiting ' || public.fix311_n(round(s.days_open::numeric)) || case when round(s.days_open::numeric) = 1 then ' day' else ' days' end
        end,
        'Oldest open report'),
      ('safety', s.p_safety, 4, case when s.safety_is_ai then 'ai_safety' else 'places' end,
        case when s.safety_is_ai then 'AI safety check' else 'Map data' end, s.safety_is_ai,
        'Safety risk', coalesce(s.safety_detail, '')),
      ('petition', s.p_petition, 5, 'neighbors', 'Neighbors', false,
        'Petition · ' || public.fix311_n(s.signatures) || case when s.signatures = 1 then ' neighbor' else ' neighbors' end,
        public.fix311_n(s.signatures) || ' of 8 signatures'),
      ('disputed', s.p_disputed, 6, 'status', 'Neighbor photos', false,
        'Marked complete but still broken',
        case when s.still_broken > 0
          then public.fix311_n(s.still_broken) || ' "still broken" ' || case when s.still_broken = 1 then 'photo' else 'photos' end || ' from neighbors'
          else 'Neighbors say it is still broken' end)
    ) as x(component, raw, ord, source, source_label, ai, txt, detail)
    where x.raw > 0
  ), '[]'::jsonb) as reasons,
  s.priority_brief,
  s.priority_brief_hash,
  s.safety_score,
  case when s.safety_is_ai then 'safety_score' else 'map' end as danger_source,
  jsonb_build_object('severity', round((s.k * greatest(s.w_severity,0))::numeric, 1), 'reports', round((s.k * greatest(s.w_reports,0))::numeric, 1),
    'waiting', round((s.k * greatest(s.w_waiting,0))::numeric, 1), 'safety', round((s.k * greatest(s.w_safety,0))::numeric, 1),
    'petition', round((s.k * greatest(s.w_petition,0))::numeric, 1), 'disputed', round((s.k * greatest(s.w_disputed,0))::numeric, 1)) as max_points,
  s.safety_detail
from final s;
alter view public.report_priority set (security_invoker = false);
grant select on public.report_priority to anon, authenticated;