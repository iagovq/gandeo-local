-- Keep the production-type guard executable on the remote schema.
-- The previous remote definition built a quoted array as one relation name,
-- so Supabase lint could not resolve the dairy tables. Each optional table is
-- checked independently and only when it exists in the current schema.

create or replace function public.change_farm_production_type(
  target_farm_id uuid,
  new_farm_type text,
  dairy_processing_enabled boolean default false,
  impact_confirmed boolean default false
)
returns table (
  farm_id uuid,
  farm_type text,
  processing_enabled boolean
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  previous_farm_type text;
  has_specific_records boolean := false;
  relation_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_farm_owner(target_farm_id) then
    raise exception 'farm_production_type_permission_denied';
  end if;

  if not impact_confirmed then
    raise exception 'farm_production_type_confirmation_required';
  end if;

  if new_farm_type not in ('beef_cattle', 'dairy_cattle') then
    raise exception 'farm_type_invalid';
  end if;

  if new_farm_type <> 'dairy_cattle' and dairy_processing_enabled then
    raise exception 'farm_dairy_processing_requires_dairy';
  end if;

  select f.farm_type
  into previous_farm_type
  from public.farms f
  where f.id = target_farm_id
  for update;

  if previous_farm_type is null then
    raise exception 'farm_update_not_found';
  end if;

  if previous_farm_type <> new_farm_type then
    if new_farm_type = 'dairy_cattle'
      and to_regclass('public.animal_market_profiles') is not null then
      execute 'select exists (select 1 from public.animal_market_profiles where farm_id = $1)'
      into has_specific_records
      using target_farm_id;
    elsif new_farm_type = 'beef_cattle' then
      foreach relation_name in array array[
        'milk_production_records',
        'milk_samples',
        'milk_deliveries',
        'milk_settlements',
        'dairy_processing_batches'
      ] loop
        if to_regclass('public.' || relation_name) is not null then
          execute format('select exists (select 1 from public.%I where farm_id = $1)', relation_name)
          into has_specific_records
          using target_farm_id;
          exit when has_specific_records;
        end if;
      end loop;
    end if;

    if has_specific_records then
      raise exception 'farm_production_type_has_specific_records';
    end if;

    update public.farms
    set farm_type = new_farm_type
    where id = target_farm_id;
  end if;

  update public.farm_production_settings
  set
    dairy_processing_enabled = case
      when new_farm_type = 'dairy_cattle' then dairy_processing_enabled
      else false
    end,
    milk_recording_mode = case
      when previous_farm_type <> new_farm_type and new_farm_type = 'dairy_cattle' then 'hybrid'
      when previous_farm_type <> new_farm_type then 'farm_total'
      else milk_recording_mode
    end,
    updated_by = auth.uid()
  where farm_production_settings.farm_id = target_farm_id;

  insert into public.audit_events (
    farm_id,
    actor_user_id,
    actor_type,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    target_farm_id,
    auth.uid(),
    'user',
    'farm.production_type_changed',
    'farm',
    target_farm_id,
    jsonb_build_object(
      'previousFarmType', previous_farm_type,
      'newFarmType', new_farm_type,
      'dairyProcessingEnabled', dairy_processing_enabled
    )
  );

  return query
  select
    f.id,
    f.farm_type,
    settings.dairy_processing_enabled
  from public.farms f
  join public.farm_production_settings settings on settings.farm_id = f.id
  where f.id = target_farm_id;
end;
$$;

revoke execute on function public.change_farm_production_type(uuid, text, boolean, boolean) from public;
grant execute on function public.change_farm_production_type(uuid, text, boolean, boolean) to authenticated;
