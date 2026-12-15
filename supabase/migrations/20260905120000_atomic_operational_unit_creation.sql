-- Keep operational unit creation and pasture linking in one transaction.
-- The link table was created in a separate migration and also needs explicit
-- Data API privileges for the authenticated dashboard user.

grant select, insert, update, delete on public.operational_unit_pastures to authenticated;

create or replace function public.create_operational_unit_with_pastures(
  p_farm_id uuid,
  p_name text,
  p_description text default null,
  p_area_hectares numeric default null,
  p_centroid_lat numeric default null,
  p_centroid_lng numeric default null,
  p_management_mode text default 'operational',
  p_contiguous_confirmed boolean default false,
  p_pasture_ids uuid[] default '{}'::uuid[]
)
returns table (
  id uuid,
  farm_id uuid,
  name text,
  description text,
  area_hectares numeric,
  centroid_lat numeric,
  centroid_lng numeric,
  management_mode text,
  contiguous_confirmed boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_unit public.operational_units%rowtype;
  v_pasture_ids uuid[];
begin
  if v_actor is null or not public.can_edit_farm(p_farm_id) then
    raise exception 'farm_permission_denied';
  end if;

  if not coalesce(p_contiguous_confirmed, false) then
    raise exception 'operational_unit_contiguity_required';
  end if;

  if nullif(trim(coalesce(p_name, '')), '') is null then
    raise exception 'operational_unit_name_required';
  end if;

  if p_area_hectares is not null and (p_area_hectares = 'NaN'::numeric or p_area_hectares <= 0) then
    raise exception 'operational_unit_area_invalid';
  end if;

  select coalesce(array_agg(distinct selected.pasture_id), '{}'::uuid[])
    into v_pasture_ids
    from unnest(coalesce(p_pasture_ids, '{}'::uuid[])) as selected(pasture_id)
   where selected.pasture_id is not null;

  if exists (
    select 1
      from unnest(v_pasture_ids) as selected(pasture_id)
      left join public.pastures pasture
        on pasture.id = selected.pasture_id
       and pasture.farm_id = p_farm_id
     where pasture.id is null
  ) then
    raise exception 'operational_unit_pastures_invalid';
  end if;

  insert into public.operational_units (
    farm_id,
    name,
    description,
    area_hectares,
    centroid_lat,
    centroid_lng,
    management_mode,
    contiguous_confirmed,
    created_by
  ) values (
    p_farm_id,
    trim(p_name),
    nullif(trim(p_description), ''),
    p_area_hectares,
    p_centroid_lat,
    p_centroid_lng,
    coalesce(p_management_mode, 'operational'),
    true,
    v_actor
  ) returning * into v_unit;

  insert into public.operational_unit_pastures (
    farm_id,
    operational_unit_id,
    pasture_id,
    created_by
  )
  select p_farm_id, v_unit.id, selected.pasture_id, v_actor
    from unnest(v_pasture_ids) as selected(pasture_id);

  return query select
    v_unit.id,
    v_unit.farm_id,
    v_unit.name,
    v_unit.description,
    v_unit.area_hectares,
    v_unit.centroid_lat,
    v_unit.centroid_lng,
    v_unit.management_mode,
    v_unit.contiguous_confirmed,
    v_unit.created_at,
    v_unit.updated_at;
exception
  when unique_violation then
    raise exception 'operational_unit_duplicate';
end;
$$;

revoke all on function public.create_operational_unit_with_pastures(uuid, text, text, numeric, numeric, numeric, text, boolean, uuid[]) from public, anon;
grant execute on function public.create_operational_unit_with_pastures(uuid, text, text, numeric, numeric, numeric, text, boolean, uuid[]) to authenticated;
