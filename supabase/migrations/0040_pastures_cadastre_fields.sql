-- ============================================================
-- 0040: Rich pasture cadastre fields
-- Enriches operational parcel records without replacing official sources.
-- ============================================================

alter table public.pastures
  add column if not exists cadastral_reference text null,
  add column if not exists province text null,
  add column if not exists municipality text null,
  add column if not exists polygon text null,
  add column if not exists parcel text null,
  add column if not exists place_name text null,
  add column if not exists centroid_lat numeric(10,7) null,
  add column if not exists centroid_lng numeric(10,7) null,
  add column if not exists source text not null default 'manual',
  add column if not exists access_notes text null,
  add column if not exists water_notes text null,
  add column if not exists fencing_status text null,
  add column if not exists pasture_status text null,
  add column if not exists last_reviewed_at date null;

alter table public.pastures
  add constraint pastures_source_check
  check (source in ('manual', 'catastro', 'sigpac'))
  not valid;

alter table public.pastures
  add constraint pastures_centroid_lat_check
  check (centroid_lat is null or (centroid_lat >= -90 and centroid_lat <= 90))
  not valid;

alter table public.pastures
  add constraint pastures_centroid_lng_check
  check (centroid_lng is null or (centroid_lng >= -180 and centroid_lng <= 180))
  not valid;

alter table public.pastures
  add constraint pastures_fencing_status_check
  check (fencing_status is null or fencing_status in ('unknown', 'good', 'needs_review', 'poor'))
  not valid;

alter table public.pastures
  add constraint pastures_pasture_status_check
  check (pasture_status is null or pasture_status in ('unknown', 'available', 'grazing', 'resting', 'needs_work'))
  not valid;

create unique index if not exists pastures_farm_cadastral_reference_key
on public.pastures(farm_id, cadastral_reference)
where cadastral_reference is not null;

create index if not exists pastures_farm_municipality_idx
on public.pastures(farm_id, municipality);

create index if not exists pastures_farm_centroid_idx
on public.pastures(farm_id, centroid_lat, centroid_lng)
where centroid_lat is not null and centroid_lng is not null;
