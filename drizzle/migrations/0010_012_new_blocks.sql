insert into public.blocks (id, ward, name, min_lng, min_lat, max_lng, max_lat, residents) values
  ('b-60th-ellis-woodlawn', 5, 'E 60th St, Ellis to Woodlawn',  -87.6012,  41.7858, -87.5964,  41.7861, 450),
  ('b-harper-5600',         5, 'S Harper Ave, 5600 block',      -87.5895,  41.7915, -87.5885,  41.7933, 340),
  ('b-dorchester-5400',     5, 'S Dorchester Ave, 5400 block',  -87.59225, 41.7957, -87.59125, 41.7979, 260),
  ('b-blackstone-5400',     5, 'S Blackstone Ave, 5400 block',  -87.5909,  41.7957, -87.5899,  41.7979, 220),
  ('b-kimbark-5600',        5, 'S Kimbark Ave, 5600 block',     -87.5954,  41.7916, -87.5942,  41.7932, 300)
on conflict (id) do update set
  ward = excluded.ward,
  name = excluded.name,
  min_lng = excluded.min_lng,
  min_lat = excluded.min_lat,
  max_lng = excluded.max_lng,
  max_lat = excluded.max_lat,
  residents = excluded.residents;
grant select, insert, update on public.blocks to anon, authenticated;
grant all on public.blocks to service_role;