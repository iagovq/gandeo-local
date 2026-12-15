alter table public.animals
  add column if not exists deleted_at timestamptz null,
  add column if not exists deleted_by uuid null references auth.users(id) on delete set null,
  add column if not exists purge_after timestamptz null;

alter table public.animals
  drop constraint if exists animals_farm_ear_tag_key;

create unique index if not exists animals_farm_ear_tag_active_key
on public.animals(farm_id, ear_tag)
where deleted_at is null;

create index if not exists animals_purge_after_idx
on public.animals(purge_after)
where deleted_at is not null and purge_after is not null;

drop policy if exists "Farm members can view animals" on public.animals;
create policy "Farm members can view active animals"
on public.animals
for select
to authenticated
using (
  public.is_farm_member(farm_id)
  and deleted_at is null
);

create policy "Farm admins can view animal trash"
on public.animals
for select
to authenticated
using (
  public.is_farm_admin(farm_id)
  and deleted_at is not null
);

drop policy if exists "Farm editors can create animals" on public.animals;
create policy "Farm editors can create active animals"
on public.animals
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
  and deleted_at is null
);

drop policy if exists "Farm editors can update animals" on public.animals;
create policy "Farm editors can update active animals"
on public.animals
for update
to authenticated
using (
  public.can_edit_farm(farm_id)
  and deleted_at is null
)
with check (
  public.can_edit_farm(farm_id)
  and deleted_at is null
);

drop policy if exists "Farm admins can delete animals" on public.animals;
revoke delete on public.animals from authenticated;
grant select, insert, update on public.animals to authenticated;

drop policy if exists "Farm members can view animal events" on public.animal_events;
create policy "Farm members can view active animal events"
on public.animal_events
for select
to authenticated
using (
  public.is_farm_member(farm_id)
  and exists (
    select 1
    from public.animals a
    where a.id = animal_events.animal_id
      and a.farm_id = animal_events.farm_id
      and a.deleted_at is null
  )
);

create policy "Farm admins can view deleted animal events"
on public.animal_events
for select
to authenticated
using (
  public.is_farm_admin(farm_id)
  and exists (
    select 1
    from public.animals a
    where a.id = animal_events.animal_id
      and a.farm_id = animal_events.farm_id
      and a.deleted_at is not null
  )
);

create or replace function public.trash_animal_for_current_user(target_animal_id uuid)
returns table (
  id uuid,
  farm_id uuid,
  ear_tag text,
  name text,
  sex text,
  breed text,
  birth_date date,
  entry_date date,
  exit_date date,
  status text,
  origin text,
  mother_ear_tag text,
  notes text,
  ixp_status public.animal_ixp_status,
  ixp_date date,
  lot_id uuid,
  created_by uuid,
  created_at timestamptz,
  updated_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid,
  purge_after timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  animal_record public.animals%rowtype;
  trash_time timestamptz := now();
begin
  if current_user_id is null then
    raise exception 'animal_trash_permission_denied';
  end if;

  select a.*
  into animal_record
  from public.animals a
  where a.id = target_animal_id
    and a.deleted_at is null
  for update;

  if not found then
    raise exception 'animal_trash_not_found';
  end if;

  if not public.is_farm_admin(animal_record.farm_id) then
    raise exception 'animal_trash_permission_denied';
  end if;

  update public.animals a
  set deleted_at = trash_time,
      deleted_by = current_user_id,
      purge_after = trash_time + interval '30 days'
  where a.id = target_animal_id
    and a.deleted_at is null;

  return query
  select a.id, a.farm_id, a.ear_tag, a.name, a.sex, a.breed, a.birth_date,
    a.entry_date, a.exit_date, a.status, a.origin, a.mother_ear_tag, a.notes,
    a.ixp_status, a.ixp_date, a.lot_id, a.created_by, a.created_at,
    a.updated_at, a.deleted_at, a.deleted_by, a.purge_after
  from public.animals a
  where a.id = target_animal_id;
end;
$$;

create or replace function public.restore_animal_for_current_user(target_animal_id uuid)
returns public.animals
language plpgsql
security definer
set search_path = public
as $$
declare
  animal_record public.animals%rowtype;
begin
  select a.*
  into animal_record
  from public.animals a
  where a.id = target_animal_id
    and a.deleted_at is not null
  for update;

  if not found then
    raise exception 'animal_restore_not_found';
  end if;

  if not public.is_farm_admin(animal_record.farm_id) then
    raise exception 'animal_restore_permission_denied';
  end if;

  if animal_record.purge_after is null or animal_record.purge_after <= now() then
    raise exception 'animal_restore_expired';
  end if;

  update public.animals a
  set deleted_at = null,
      deleted_by = null,
      purge_after = null
  where a.id = target_animal_id
    and a.deleted_at is not null
    and a.purge_after > now()
  returning a.* into animal_record;

  if not found then
    raise exception 'animal_restore_not_found';
  end if;

  return animal_record;
end;
$$;

create or replace function public.list_deleted_animals_for_farm(target_farm_id uuid)
returns table (
  id uuid,
  farm_id uuid,
  ear_tag text,
  name text,
  sex text,
  breed text,
  birth_date date,
  entry_date date,
  exit_date date,
  status text,
  origin text,
  mother_ear_tag text,
  notes text,
  ixp_status public.animal_ixp_status,
  ixp_date date,
  lot_id uuid,
  created_by uuid,
  created_at timestamptz,
  updated_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid,
  purge_after timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.farm_id, a.ear_tag, a.name, a.sex, a.breed, a.birth_date,
    a.entry_date, a.exit_date, a.status, a.origin, a.mother_ear_tag, a.notes,
    a.ixp_status, a.ixp_date, a.lot_id, a.created_by, a.created_at,
    a.updated_at, a.deleted_at, a.deleted_by, a.purge_after
  from public.animals a
  where a.farm_id = target_farm_id
    and a.deleted_at is not null
    and public.is_farm_admin(target_farm_id)
  order by a.deleted_at desc, a.id desc;
$$;

revoke execute on function public.trash_animal_for_current_user(uuid) from public;
revoke execute on function public.restore_animal_for_current_user(uuid) from public;
revoke execute on function public.list_deleted_animals_for_farm(uuid) from public;

grant execute on function public.trash_animal_for_current_user(uuid) to authenticated;
grant execute on function public.restore_animal_for_current_user(uuid) to authenticated;
grant execute on function public.list_deleted_animals_for_farm(uuid) to authenticated;
