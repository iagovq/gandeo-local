-- Dairy phase 1: production orientation and farm-scoped settings.
-- Existing farms remain beef farms and receive a compatible settings row.

alter table public.farms
  drop constraint if exists farms_farm_type_check;

alter table public.farms
  add constraint farms_farm_type_check
  check (farm_type in ('beef_cattle', 'dairy_cattle'));

create table public.farm_production_settings (
  farm_id uuid primary key references public.farms(id) on delete cascade,
  dairy_processing_enabled boolean not null default false,
  milk_recording_mode text not null default 'farm_total',
  default_milk_unit text not null default 'l',
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint farm_production_settings_recording_mode_check
    check (milk_recording_mode in ('farm_total', 'tank', 'individual', 'hybrid')),
  constraint farm_production_settings_milk_unit_check
    check (default_milk_unit in ('l'))
);

insert into public.farm_production_settings (
  farm_id,
  dairy_processing_enabled,
  milk_recording_mode,
  default_milk_unit,
  created_by,
  updated_by
)
select
  id,
  false,
  'farm_total',
  'l',
  created_by,
  created_by
from public.farms
on conflict (farm_id) do nothing;

create trigger farm_production_settings_set_updated_at
before update on public.farm_production_settings
for each row execute function public.set_updated_at();

alter table public.farm_production_settings enable row level security;

revoke all on public.farm_production_settings from anon, authenticated, service_role;
grant select, insert, update on public.farm_production_settings to authenticated;
grant select, insert, update, delete on public.farm_production_settings to service_role;

create policy "Farm members can view production settings"
on public.farm_production_settings
for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create production settings"
on public.farm_production_settings
for insert to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = (select auth.uid())
  and updated_by = (select auth.uid())
);

create policy "Farm editors can update production settings"
on public.farm_production_settings
for update to authenticated
using (public.can_edit_farm(farm_id))
with check (
  public.can_edit_farm(farm_id)
  and updated_by = (select auth.uid())
);

drop function if exists public.create_farm_for_current_user(text, text, text, text);

create function public.create_farm_for_current_user(
  farm_name text,
  farm_province text default null,
  farm_municipality text default null,
  farm_rega text default null,
  farm_type_input text default 'beef_cattle',
  farm_dairy_processing_enabled boolean default false
)
returns table (
  id uuid,
  name text,
  rega text,
  province text,
  municipality text,
  farm_type text,
  created_by uuid,
  created_at timestamptz,
  updated_at timestamptz,
  member_role text
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_farm_id uuid := gen_random_uuid();
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if nullif(trim(farm_name), '') is null then
    raise exception 'Farm name is required';
  end if;

  if farm_type_input not in ('beef_cattle', 'dairy_cattle') then
    raise exception 'farm_type_invalid';
  end if;

  if farm_type_input <> 'dairy_cattle' and farm_dairy_processing_enabled then
    raise exception 'farm_dairy_processing_requires_dairy';
  end if;

  insert into public.farms (
    id,
    name,
    province,
    municipality,
    rega,
    farm_type,
    created_by
  )
  values (
    new_farm_id,
    trim(farm_name),
    nullif(trim(farm_province), ''),
    nullif(trim(farm_municipality), ''),
    nullif(trim(farm_rega), ''),
    farm_type_input,
    auth.uid()
  );

  insert into public.farm_members (farm_id, user_id, role)
  values (new_farm_id, auth.uid(), 'owner');

  insert into public.farm_production_settings (
    farm_id,
    dairy_processing_enabled,
    milk_recording_mode,
    default_milk_unit,
    created_by,
    updated_by
  ) values (
    new_farm_id,
    farm_dairy_processing_enabled,
    case when farm_type_input = 'dairy_cattle' then 'hybrid' else 'farm_total' end,
    'l',
    auth.uid(),
    auth.uid()
  );

  return query
  select
    f.id,
    f.name,
    f.rega,
    f.province,
    f.municipality,
    f.farm_type,
    f.created_by,
    f.created_at,
    f.updated_at,
    fm.role as member_role
  from public.farms f
  join public.farm_members fm on fm.farm_id = f.id
  where f.id = new_farm_id
    and fm.user_id = auth.uid();
end;
$$;

revoke execute on function public.create_farm_for_current_user(text, text, text, text, text, boolean) from public;
grant execute on function public.create_farm_for_current_user(text, text, text, text, text, boolean) to authenticated;

create function public.change_farm_production_type(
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
