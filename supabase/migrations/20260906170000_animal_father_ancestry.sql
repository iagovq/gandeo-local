alter table public.animals
  add column if not exists father_ear_tag text null;

comment on column public.animals.father_ear_tag is
  'Optional direct paternal ancestor reference captured from the animal genealogy editor. Historical breeding records remain the fallback source.';

-- The trash RPCs expose explicit columns rather than returning the whole row.
-- Keep the new relationship when an animal is trashed and list it again while
-- it is recoverable; restore already returns public.animals%rowtype.
drop function if exists public.trash_animal_for_current_user(uuid);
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
  father_ear_tag text,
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
    a.entry_date, a.exit_date, a.status, a.origin, a.mother_ear_tag,
    a.father_ear_tag, a.notes, a.ixp_status, a.ixp_date, a.lot_id,
    a.created_by, a.created_at, a.updated_at, a.deleted_at, a.deleted_by,
    a.purge_after
  from public.animals a
  where a.id = target_animal_id;
end;
$$;

drop function if exists public.list_deleted_animals_for_farm(uuid);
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
  father_ear_tag text,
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
    a.entry_date, a.exit_date, a.status, a.origin, a.mother_ear_tag,
    a.father_ear_tag, a.notes, a.ixp_status, a.ixp_date, a.lot_id,
    a.created_by, a.created_at, a.updated_at, a.deleted_at, a.deleted_by,
    a.purge_after
  from public.animals a
  where a.farm_id = target_farm_id
    and a.deleted_at is not null
    and public.is_farm_admin(target_farm_id)
  order by a.deleted_at desc, a.id desc;
$$;

revoke execute on function public.trash_animal_for_current_user(uuid) from public;
revoke execute on function public.list_deleted_animals_for_farm(uuid) from public;
grant execute on function public.trash_animal_for_current_user(uuid) to authenticated;
grant execute on function public.list_deleted_animals_for_farm(uuid) to authenticated;
