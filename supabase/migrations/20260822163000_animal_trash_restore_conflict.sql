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

  if exists (
    select 1
    from public.animals active_animal
    where active_animal.farm_id = animal_record.farm_id
      and active_animal.ear_tag = animal_record.ear_tag
      and active_animal.deleted_at is null
  ) then
    raise exception 'animal_restore_duplicate';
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
