-- Link the existing pasture records (including cadastral references) to the
-- operational unit used by the regenerative grazing workflow.
--
-- This is intentionally separate from operational_unit_parcels: the latter
-- stores normalized cadastral imports, while this table keeps the MVP's
-- user-facing pasture records as the source of truth until an official
-- cadastral geometry is available.

create table if not exists public.operational_unit_pastures (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  operational_unit_id uuid not null,
  pasture_id uuid not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint operational_unit_pastures_unit_farm_fk
    foreign key (operational_unit_id, farm_id)
    references public.operational_units(id, farm_id) on delete cascade,
  constraint operational_unit_pastures_pasture_farm_fk
    foreign key (pasture_id, farm_id)
    references public.pastures(id, farm_id) on delete cascade,
  constraint operational_unit_pastures_unique unique (operational_unit_id, pasture_id)
);

create index if not exists operational_unit_pastures_farm_unit_idx
  on public.operational_unit_pastures(farm_id, operational_unit_id);

create index if not exists operational_unit_pastures_farm_pasture_idx
  on public.operational_unit_pastures(farm_id, pasture_id);

alter table public.operational_unit_pastures enable row level security;

drop policy if exists operational_unit_pastures_select on public.operational_unit_pastures;
create policy operational_unit_pastures_select
  on public.operational_unit_pastures for select
  using (public.is_farm_member(farm_id));

drop policy if exists operational_unit_pastures_insert on public.operational_unit_pastures;
create policy operational_unit_pastures_insert
  on public.operational_unit_pastures for insert
  with check (
    public.can_edit_farm(farm_id)
    and created_by = auth.uid()
  );

drop policy if exists operational_unit_pastures_delete on public.operational_unit_pastures;
create policy operational_unit_pastures_delete
  on public.operational_unit_pastures for delete
  using (public.is_farm_admin(farm_id));
