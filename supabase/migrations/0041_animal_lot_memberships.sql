alter table public.lots
drop constraint if exists lots_purpose_check;

alter table public.lots
add constraint lots_purpose_check
check (purpose in ('fattening', 'breeding', 'sales', 'quarantine', 'pasture', 'other'));

create table public.animal_lot_memberships (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  lot_id uuid not null,
  animal_id uuid not null,
  joined_at timestamptz not null default now(),
  left_at timestamptz null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint animal_lot_memberships_lot_farm_fk
    foreign key (lot_id, farm_id)
    references public.lots(id, farm_id)
    on delete cascade,
  constraint animal_lot_memberships_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint animal_lot_memberships_dates_check
    check (left_at is null or left_at >= joined_at)
);

create unique index animal_lot_memberships_active_unique
on public.animal_lot_memberships(farm_id, lot_id, animal_id)
where left_at is null;

create index animal_lot_memberships_farm_lot_idx
on public.animal_lot_memberships(farm_id, lot_id, left_at, joined_at desc);

create index animal_lot_memberships_farm_animal_idx
on public.animal_lot_memberships(farm_id, animal_id, left_at, joined_at desc);

create trigger animal_lot_memberships_set_updated_at
before update on public.animal_lot_memberships
for each row execute function public.set_updated_at();

alter table public.animal_lot_memberships enable row level security;

grant select, insert, update, delete on public.animal_lot_memberships to authenticated;

create policy "Farm members can view animal lot memberships"
on public.animal_lot_memberships for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create animal lot memberships"
on public.animal_lot_memberships for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update animal lot memberships"
on public.animal_lot_memberships for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete animal lot memberships"
on public.animal_lot_memberships for delete to authenticated
using (public.is_farm_admin(farm_id));

insert into public.animal_lot_memberships (
  farm_id,
  lot_id,
  animal_id,
  joined_at,
  created_by,
  created_at,
  updated_at
)
select
  farm_id,
  lot_id,
  id,
  created_at,
  created_by,
  created_at,
  updated_at
from public.animals
where lot_id is not null
on conflict do nothing;
