-- Operational foundation for the approved livestock workflows.
-- Geometry is stored as validated GeoJSON for now. A future PostGIS migration
-- can add generated geometry without changing the product contract.

create table public.operational_units (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  description text null,
  area_hectares numeric(10,2) null,
  boundary_geojson jsonb null,
  centroid_lat numeric(9,6) null,
  centroid_lng numeric(9,6) null,
  management_mode text not null default 'simple',
  contiguous_confirmed boolean not null default false,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint operational_units_name_check check (length(trim(name)) > 0),
  constraint operational_units_area_check check (area_hectares is null or area_hectares > 0),
  constraint operational_units_mode_check check (management_mode in ('simple', 'operational', 'precise')),
  constraint operational_units_lat_check check (centroid_lat is null or centroid_lat between -90 and 90),
  constraint operational_units_lng_check check (centroid_lng is null or centroid_lng between -180 and 180),
  constraint operational_units_farm_name_key unique (farm_id, name),
  constraint operational_units_id_farm_key unique (id, farm_id)
);

create table public.cadastral_parcels (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  cadastral_reference text not null,
  province text null,
  municipality text null,
  place_name text null,
  area_hectares numeric(10,2) null,
  boundary_geojson jsonb null,
  source text not null default 'manual',
  last_verified_at timestamptz null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cadastral_parcels_reference_check check (length(trim(cadastral_reference)) > 0),
  constraint cadastral_parcels_area_check check (area_hectares is null or area_hectares > 0),
  constraint cadastral_parcels_source_check check (source in ('manual', 'catastro', 'sigpac', 'imported')),
  constraint cadastral_parcels_farm_reference_key unique (farm_id, cadastral_reference),
  constraint cadastral_parcels_id_farm_key unique (id, farm_id)
);

create table public.operational_unit_parcels (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  operational_unit_id uuid not null,
  cadastral_parcel_id uuid not null,
  is_primary boolean not null default false,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint operational_unit_parcels_unit_farm_fk foreign key (operational_unit_id, farm_id)
    references public.operational_units(id, farm_id) on delete cascade,
  constraint operational_unit_parcels_parcel_farm_fk foreign key (cadastral_parcel_id, farm_id)
    references public.cadastral_parcels(id, farm_id) on delete cascade,
  constraint operational_unit_parcels_unique unique (operational_unit_id, cadastral_parcel_id)
);

create table public.pasture_sectors (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  operational_unit_id uuid not null,
  name text not null,
  area_hectares numeric(10,2) not null,
  boundary_geojson jsonb null,
  sector_kind text not null default 'temporary',
  source text not null default 'manual',
  active boolean not null default true,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pasture_sectors_unit_farm_fk foreign key (operational_unit_id, farm_id)
    references public.operational_units(id, farm_id) on delete cascade,
  constraint pasture_sectors_name_check check (length(trim(name)) > 0),
  constraint pasture_sectors_area_check check (area_hectares > 0),
  constraint pasture_sectors_kind_check check (sector_kind in ('permanent', 'temporary')),
  constraint pasture_sectors_source_check check (source in ('manual', 'suggested', 'imported')),
  constraint pasture_sectors_unit_name_key unique (operational_unit_id, name),
  constraint pasture_sectors_id_farm_key unique (id, farm_id)
);

create table public.grazing_occupations (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  operational_unit_id uuid not null,
  sector_id uuid null,
  lot_id uuid null,
  started_at timestamptz not null,
  ended_at timestamptz null,
  area_hectares numeric(10,2) null,
  occupation_kind text not null default 'grazing',
  status text not null default 'planned',
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint grazing_occupations_unit_farm_fk foreign key (operational_unit_id, farm_id)
    references public.operational_units(id, farm_id) on delete cascade,
  constraint grazing_occupations_sector_farm_fk foreign key (sector_id, farm_id)
    references public.pasture_sectors(id, farm_id) on delete set null,
  constraint grazing_occupations_lot_farm_fk foreign key (lot_id, farm_id)
    references public.lots(id, farm_id) on delete set null,
  constraint grazing_occupations_dates_check check (ended_at is null or ended_at >= started_at),
  constraint grazing_occupations_area_check check (area_hectares is null or area_hectares > 0),
  constraint grazing_occupations_kind_check check (occupation_kind in ('grazing', 'rest', 'closure', 'other')),
  constraint grazing_occupations_status_check check (status in ('planned', 'active', 'completed', 'cancelled'))
);

create table public.field_activities (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  operational_unit_id uuid not null,
  activity_type text not null,
  planned_date date null,
  completed_date date null,
  status text not null default 'planned',
  provider text null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint field_activities_unit_farm_fk foreign key (operational_unit_id, farm_id)
    references public.operational_units(id, farm_id) on delete cascade,
  constraint field_activities_type_check check (activity_type in ('mowing', 'fertilization', 'seeding', 'fencing', 'irrigation', 'inspection', 'other')),
  constraint field_activities_status_check check (status in ('planned', 'in_progress', 'completed', 'cancelled')),
  constraint field_activities_dates_check check (completed_date is null or planned_date is null or completed_date >= planned_date),
  constraint field_activities_id_farm_key unique (id, farm_id)
);

create table public.field_mowing_details (
  activity_id uuid primary key,
  farm_id uuid not null references public.farms(id) on delete cascade,
  cut_number integer null,
  cut_date date null,
  estimated_yield_kg numeric(12,2) null,
  actual_yield_kg numeric(12,2) null,
  destination text null,
  weather_notes text null,
  quality_notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint field_mowing_cut_number_check check (cut_number is null or cut_number > 0),
  constraint field_mowing_estimated_yield_check check (estimated_yield_kg is null or estimated_yield_kg >= 0),
  constraint field_mowing_actual_yield_check check (actual_yield_kg is null or actual_yield_kg >= 0)
);

alter table public.field_mowing_details
  add constraint field_mowing_details_activity_farm_fk
  foreign key (activity_id, farm_id)
  references public.field_activities(id, farm_id) on delete cascade;

create table public.animal_note_versions (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  note text null,
  source text not null default 'manual',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint animal_note_versions_source_check check (source in ('manual', 'import', 'system'))
);

alter table public.animal_note_versions
  add constraint animal_note_versions_animal_farm_fk
  foreign key (animal_id, farm_id)
  references public.animals(id, farm_id) on delete cascade;

create table public.feed_plans (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  stage text not null,
  active boolean not null default true,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feed_plans_name_check check (length(trim(name)) > 0),
  constraint feed_plans_stage_check check (stage in ('calf', 'heifer', 'nurse', 'breeding_female', 'fattening', 'maintenance', 'custom')),
  constraint feed_plans_farm_name_key unique (farm_id, name),
  constraint feed_plans_id_farm_key unique (id, farm_id)
);

create table public.feed_plan_lines (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  feed_plan_id uuid not null,
  feed_product_id uuid not null,
  quantity_kg_per_day numeric(10,3) not null,
  quantity_unit text not null default 'kg',
  optional boolean not null default false,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feed_plan_lines_plan_farm_fk foreign key (feed_plan_id, farm_id)
    references public.feed_plans(id, farm_id) on delete cascade,
  constraint feed_plan_lines_product_farm_fk foreign key (feed_product_id, farm_id)
    references public.feed_products(id, farm_id) on delete restrict,
  constraint feed_plan_lines_quantity_check check (quantity_kg_per_day > 0),
  constraint feed_plan_lines_unit_check check (quantity_unit in ('kg', 'g', 'l', 'unit'))
);

create table public.animal_feed_assignments (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  feed_plan_id uuid not null,
  animal_id uuid not null,
  start_date date not null default current_date,
  end_date date null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint animal_feed_assignments_plan_farm_fk foreign key (feed_plan_id, farm_id)
    references public.feed_plans(id, farm_id) on delete cascade,
  constraint animal_feed_assignments_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete cascade,
  constraint animal_feed_assignments_dates_check check (end_date is null or end_date >= start_date)
);

create table public.animal_feed_overrides (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  feed_product_id uuid not null,
  start_date date not null default current_date,
  end_date date null,
  quantity_kg_per_day numeric(10,3) not null,
  reason text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint animal_feed_overrides_dates_check check (end_date is null or end_date >= start_date),
  constraint animal_feed_overrides_quantity_check check (quantity_kg_per_day > 0),
  constraint animal_feed_overrides_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete cascade,
  constraint animal_feed_overrides_product_farm_fk foreign key (feed_product_id, farm_id)
    references public.feed_products(id, farm_id) on delete restrict
);

create table public.animal_feed_records (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  feed_product_id uuid null,
  record_date date not null default current_date,
  quantity_kg numeric(10,3) null,
  option_code text null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint animal_feed_records_quantity_check check (quantity_kg is null or quantity_kg >= 0)
);

alter table public.animal_feed_records
  add constraint animal_feed_records_animal_farm_fk
  foreign key (animal_id, farm_id)
  references public.animals(id, farm_id) on delete cascade,
  add constraint animal_feed_records_product_farm_fk
  foreign key (feed_product_id, farm_id)
  references public.feed_products(id, farm_id) on delete set null;

create table public.gestation_events (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  breeding_event_id uuid null,
  event_type text not null,
  event_date date not null default current_date,
  outcome text null,
  details jsonb not null default '{}'::jsonb,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gestation_events_type_check check (event_type in ('heat', 'insemination', 'bull_service', 'pregnancy_check', 'abortion', 'loss', 'birth', 'weaning', 'other')),
  constraint gestation_events_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete cascade,
  constraint gestation_events_breeding_farm_fk foreign key (breeding_event_id, farm_id)
    references public.breeding_events(id, farm_id) on delete set null,
  constraint gestation_events_outcome_check check (outcome is null or outcome in ('positive', 'negative', 'uncertain', 'normal', 'complication', 'loss', 'unknown'))
);

create table public.weather_sources (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  source_kind text not null,
  source_code text null,
  name text not null,
  latitude numeric(9,6) null,
  longitude numeric(9,6) null,
  distance_km numeric(10,2) null,
  is_primary boolean not null default false,
  enabled boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint weather_sources_kind_check check (source_kind in ('aemet', 'station', 'manual')),
  constraint weather_sources_distance_check check (distance_km is null or distance_km >= 0),
  constraint weather_sources_id_farm_key unique (id, farm_id)
);

create table public.weather_observations (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  weather_source_id uuid not null,
  observed_at timestamptz not null,
  precipitation_mm numeric(10,2) null,
  temperature_c numeric(6,2) null,
  humidity_percent numeric(5,2) null,
  raw_payload jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint weather_observations_precipitation_check check (precipitation_mm is null or precipitation_mm >= 0),
  constraint weather_observations_humidity_check check (humidity_percent is null or humidity_percent between 0 and 100),
  constraint weather_observations_unique unique (weather_source_id, observed_at),
  constraint weather_observations_source_farm_fk foreign key (weather_source_id, farm_id)
    references public.weather_sources(id, farm_id) on delete cascade
);

create table public.weather_sync_runs (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  source_kind text not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz null,
  status text not null default 'running',
  observations_count integer not null default 0,
  error_message text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  constraint weather_sync_runs_kind_check check (source_kind in ('aemet', 'station')),
  constraint weather_sync_runs_status_check check (status in ('running', 'completed', 'failed')),
  constraint weather_sync_runs_count_check check (observations_count >= 0)
);

create table public.evidence_assets (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  storage_path text not null,
  original_filename text not null,
  mime_type text null,
  size_bytes bigint null,
  content_hash text null,
  source text not null default 'manual',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint evidence_assets_source_check check (source in ('manual', 'document', 'telegram', 'email', 'generated')),
  constraint evidence_assets_size_check check (size_bytes is null or size_bytes >= 0),
  constraint evidence_assets_id_farm_key unique (id, farm_id)
);

create table public.evidence_packages (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  purpose text null,
  status text not null default 'draft',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evidence_packages_name_check check (length(trim(name)) > 0),
  constraint evidence_packages_status_check check (status in ('draft', 'ready', 'exported', 'archived')),
  constraint evidence_packages_id_farm_key unique (id, farm_id)
);

create table public.evidence_package_items (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  package_id uuid not null,
  evidence_asset_id uuid not null,
  sort_order integer not null default 0,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint evidence_package_items_order_check check (sort_order >= 0),
  constraint evidence_package_items_package_farm_fk foreign key (package_id, farm_id)
    references public.evidence_packages(id, farm_id) on delete cascade,
  constraint evidence_package_items_asset_farm_fk foreign key (evidence_asset_id, farm_id)
    references public.evidence_assets(id, farm_id) on delete restrict,
  constraint evidence_package_items_unique unique (package_id, evidence_asset_id)
);

create index operational_units_farm_idx on public.operational_units(farm_id, created_at desc);
create index cadastral_parcels_farm_idx on public.cadastral_parcels(farm_id, cadastral_reference);
create index pasture_sectors_unit_idx on public.pasture_sectors(farm_id, operational_unit_id, active);
create index grazing_occupations_unit_date_idx on public.grazing_occupations(farm_id, operational_unit_id, started_at desc);
create index field_activities_unit_date_idx on public.field_activities(farm_id, operational_unit_id, planned_date desc);
create index animal_note_versions_animal_idx on public.animal_note_versions(farm_id, animal_id, created_at desc);
create index feed_plans_farm_stage_idx on public.feed_plans(farm_id, stage, active);
create index animal_feed_assignments_animal_idx on public.animal_feed_assignments(farm_id, animal_id, start_date desc);
create index animal_feed_records_animal_date_idx on public.animal_feed_records(farm_id, animal_id, record_date desc);
create index gestation_events_animal_date_idx on public.gestation_events(farm_id, animal_id, event_date desc);
create index weather_observations_farm_date_idx on public.weather_observations(farm_id, observed_at desc);
create index evidence_packages_farm_idx on public.evidence_packages(farm_id, updated_at desc);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'operational_units', 'cadastral_parcels', 'pasture_sectors', 'grazing_occupations',
    'field_activities', 'field_mowing_details', 'feed_plans', 'feed_plan_lines',
    'animal_feed_assignments', 'animal_feed_overrides', 'gestation_events',
    'weather_sources', 'evidence_packages'
  ] loop
    execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()', table_name, table_name);
  end loop;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'operational_units', 'cadastral_parcels', 'pasture_sectors', 'grazing_occupations',
    'field_activities', 'field_mowing_details',
    'feed_plans', 'feed_plan_lines', 'animal_feed_assignments', 'animal_feed_overrides',
    'animal_feed_records', 'gestation_events', 'weather_sources', 'weather_observations',
    'weather_sync_runs', 'evidence_assets', 'evidence_packages', 'evidence_package_items'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_farm_member(farm_id))', table_name || '_members_select', table_name);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_edit_farm(farm_id) and created_by = auth.uid())', table_name || '_editors_insert', table_name);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_edit_farm(farm_id)) with check (public.can_edit_farm(farm_id))', table_name || '_editors_update', table_name);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_farm_admin(farm_id))', table_name || '_admins_delete', table_name);
  end loop;
end;
$$;

alter table public.operational_unit_parcels enable row level security;
grant select, insert, update, delete on public.operational_unit_parcels to authenticated;
create policy operational_unit_parcels_members_select on public.operational_unit_parcels for select to authenticated using (public.is_farm_member(farm_id));
create policy operational_unit_parcels_editors_insert on public.operational_unit_parcels for insert to authenticated with check (public.can_edit_farm(farm_id) and created_by = auth.uid());
create policy operational_unit_parcels_editors_update on public.operational_unit_parcels for update to authenticated using (public.can_edit_farm(farm_id)) with check (public.can_edit_farm(farm_id));
create policy operational_unit_parcels_admins_delete on public.operational_unit_parcels for delete to authenticated using (public.is_farm_admin(farm_id));

alter table public.animal_note_versions enable row level security;
grant select, insert on public.animal_note_versions to authenticated;
create policy animal_note_versions_members_select on public.animal_note_versions for select to authenticated using (public.is_farm_member(farm_id));
create policy animal_note_versions_editors_insert on public.animal_note_versions for insert to authenticated with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

revoke all on public.animal_note_versions from anon;
revoke all on public.evidence_assets from anon;
revoke all on public.evidence_packages from anon;
revoke all on public.evidence_package_items from anon;
