create table public.pastures (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  area_hectares numeric(10,2) null,
  coordinates jsonb null,
  current_lot_id uuid null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pastures_id_farm_id_key unique (id, farm_id),
  constraint pastures_farm_name_key unique (farm_id, name),
  constraint pastures_name_check check (length(trim(name)) > 0),
  constraint pastures_area_check check (area_hectares is null or area_hectares > 0),
  constraint pastures_current_lot_farm_fk
    foreign key (current_lot_id, farm_id)
    references public.lots(id, farm_id)
    on delete set null
);

create table public.pasture_rotations (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  pasture_id uuid not null,
  lot_id uuid not null,
  start_date date not null,
  end_date date null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pasture_rotations_pasture_farm_fk
    foreign key (pasture_id, farm_id)
    references public.pastures(id, farm_id)
    on delete cascade,
  constraint pasture_rotations_lot_farm_fk
    foreign key (lot_id, farm_id)
    references public.lots(id, farm_id)
    on delete cascade,
  constraint pasture_rotations_date_check check (end_date is null or end_date >= start_date)
);

create index pastures_farm_created_at_idx on public.pastures(farm_id, created_at desc);
create index pasture_rotations_farm_pasture_idx on public.pasture_rotations(farm_id, pasture_id, start_date desc);

create trigger pastures_set_updated_at
before update on public.pastures
for each row execute function public.set_updated_at();

create trigger pasture_rotations_set_updated_at
before update on public.pasture_rotations
for each row execute function public.set_updated_at();

alter table public.pastures enable row level security;
alter table public.pasture_rotations enable row level security;

grant select, insert, update, delete on public.pastures to authenticated;
grant select, insert, update, delete on public.pasture_rotations to authenticated;

create policy "Farm members can view pastures"
on public.pastures for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create pastures"
on public.pastures for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update pastures"
on public.pastures for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete pastures"
on public.pastures for delete to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm members can view pasture rotations"
on public.pasture_rotations for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create pasture rotations"
on public.pasture_rotations for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update pasture rotations"
on public.pasture_rotations for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete pasture rotations"
on public.pasture_rotations for delete to authenticated
using (public.is_farm_admin(farm_id));

