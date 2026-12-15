create table public.animals (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  ear_tag text not null,
  name text null,
  sex text not null default 'unknown',
  breed text null,
  birth_date date null,
  entry_date date null,
  exit_date date null,
  status text not null default 'active',
  origin text null,
  mother_ear_tag text null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint animals_id_farm_id_key unique (id, farm_id),
  constraint animals_farm_ear_tag_key unique (farm_id, ear_tag),
  constraint animals_ear_tag_check check (length(trim(ear_tag)) > 0),
  constraint animals_sex_check check (sex in ('female', 'male', 'unknown')),
  constraint animals_status_check check (status in ('active', 'sold', 'dead', 'missing', 'archived')),
  constraint animals_birth_date_check check (birth_date is null or birth_date <= current_date + interval '1 day'),
  constraint animals_entry_exit_date_check check (exit_date is null or entry_date is null or exit_date >= entry_date)
);

create table public.animal_events (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null,
  farm_id uuid not null references public.farms(id) on delete cascade,
  type text not null,
  event_date date not null default current_date,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint animal_events_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint animal_events_type_check check (type in ('created', 'updated', 'status_changed', 'note'))
);

create index animals_farm_status_idx on public.animals(farm_id, status, created_at desc);
create index animals_farm_birth_date_idx on public.animals(farm_id, birth_date desc nulls last);
create index animal_events_farm_created_at_idx on public.animal_events(farm_id, created_at desc);
create index animal_events_animal_created_at_idx on public.animal_events(animal_id, created_at desc);

create trigger animals_set_updated_at
before update on public.animals
for each row execute function public.set_updated_at();

alter table public.animals enable row level security;
alter table public.animal_events enable row level security;

grant select, insert, update, delete on public.animals to authenticated;
grant select, insert, update, delete on public.animal_events to authenticated;

create policy "Farm members can view animals"
on public.animals
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create animals"
on public.animals
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update animals"
on public.animals
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete animals"
on public.animals
for delete
to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm members can view animal events"
on public.animal_events
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create animal events"
on public.animal_events
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update animal events"
on public.animal_events
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete animal events"
on public.animal_events
for delete
to authenticated
using (public.is_farm_admin(farm_id));
