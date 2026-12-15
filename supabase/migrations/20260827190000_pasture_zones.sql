-- Internal management areas drawn inside a user-facing pasture.
-- The original cadastral data remains untouched; zones are an operational layer.

alter table public.pastures
  add column if not exists boundary_geojson jsonb null;

create table if not exists public.pasture_zones (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  pasture_id uuid not null,
  name text not null,
  kind text not null default 'grazing',
  boundary_geojson jsonb not null,
  area_ha numeric(10,4) not null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pasture_zones_pasture_farm_fk
    foreign key (pasture_id, farm_id)
    references public.pastures(id, farm_id) on delete cascade,
  constraint pasture_zones_name_check check (length(trim(name)) > 0),
  constraint pasture_zones_kind_check check (kind in ('grazing', 'regeneration', 'reserve', 'other')),
  constraint pasture_zones_area_check check (area_ha > 0),
  constraint pasture_zones_farm_pasture_name_key unique (farm_id, pasture_id, name),
  constraint pasture_zones_id_farm_key unique (id, farm_id)
);

create index if not exists pasture_zones_farm_pasture_idx
  on public.pasture_zones(farm_id, pasture_id, created_at desc);

drop trigger if exists pasture_zones_set_updated_at on public.pasture_zones;
create trigger pasture_zones_set_updated_at
before update on public.pasture_zones
for each row execute function public.set_updated_at();

alter table public.pasture_zones enable row level security;

grant select, insert, update, delete on public.pasture_zones to authenticated;

drop policy if exists pasture_zones_select on public.pasture_zones;
create policy pasture_zones_select
on public.pasture_zones for select to authenticated
using (public.is_farm_member(farm_id));

drop policy if exists pasture_zones_insert on public.pasture_zones;
create policy pasture_zones_insert
on public.pasture_zones for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

drop policy if exists pasture_zones_update on public.pasture_zones;
create policy pasture_zones_update
on public.pasture_zones for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

drop policy if exists pasture_zones_delete on public.pasture_zones;
create policy pasture_zones_delete
on public.pasture_zones for delete to authenticated
using (public.is_farm_admin(farm_id));
