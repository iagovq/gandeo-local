-- Add pasture-scoped overloads without breaking the phase-two/phase-three
-- functions already used by older clients. The required fifth argument keeps
-- PostgreSQL function resolution unambiguous for the legacy signatures.

create or replace function public.create_cuaderno_activity(
  p_farm_id uuid,
  p_operational_unit_id uuid,
  p_activity_type text,
  p_activity_date date,
  p_pasture_id uuid,
  p_sector_id uuid default null,
  p_lot_id uuid default null,
  p_notes text default null,
  p_incident_category text default null,
  p_priority text default 'medium',
  p_due_date date default null,
  p_create_task boolean default false,
  p_area_hectares numeric default null,
  p_is_partial boolean default false,
  p_cut_number integer default null,
  p_estimated_yield_kg numeric default null,
  p_actual_yield_kg numeric default null,
  p_destination text default null,
  p_weather_notes text default null,
  p_quality_notes text default null
)
returns table(activity_id uuid, task_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_activity_id uuid;
  v_task_id uuid;
begin
  if v_actor is null or not public.can_edit_farm(p_farm_id) then
    raise exception 'farm_edit_forbidden';
  end if;

  if p_pasture_id is not null and not exists (
    select 1 from public.pastures
    where id = p_pasture_id and farm_id = p_farm_id
  ) then
    raise exception 'pasture_farm_forbidden';
  end if;

  if p_create_task and p_activity_type <> 'incident' then
    raise exception 'activity_task_only_for_incidents';
  end if;

  insert into public.field_activities (
    farm_id,
    operational_unit_id,
    pasture_id,
    activity_type,
    sector_id,
    lot_id,
    incident_category,
    priority,
    due_date,
    planned_date,
    completed_date,
    status,
    notes,
    created_by
  ) values (
    p_farm_id,
    p_operational_unit_id,
    p_pasture_id,
    p_activity_type,
    p_sector_id,
    p_lot_id,
    case when p_activity_type = 'incident' then p_incident_category else null end,
    p_priority,
    p_due_date,
    p_activity_date,
    p_activity_date,
    'completed',
    p_notes,
    v_actor
  ) returning id into v_activity_id;

  if p_activity_type = 'mowing' then
    insert into public.field_mowing_details (
      activity_id,
      farm_id,
      sector_id,
      area_hectares,
      is_partial,
      cut_number,
      cut_date,
      estimated_yield_kg,
      actual_yield_kg,
      destination,
      weather_notes,
      quality_notes,
      created_by
    ) values (
      v_activity_id,
      p_farm_id,
      p_sector_id,
      p_area_hectares,
      p_is_partial,
      p_cut_number,
      p_activity_date,
      p_estimated_yield_kg,
      p_actual_yield_kg,
      p_destination,
      p_weather_notes,
      p_quality_notes,
      v_actor
    );
  end if;

  if p_create_task then
    insert into public.alerts (
      farm_id,
      type,
      category,
      title,
      description,
      reference_type,
      reference_id,
      due_date,
      priority,
      created_by
    ) values (
      p_farm_id,
      'custom',
      'other',
      'Incidencia de campo',
      coalesce(p_incident_category, 'other') || case when p_notes is null then '' else ' · ' || p_notes end,
      'field_activity',
      v_activity_id,
      p_due_date,
      p_priority,
      v_actor
    ) returning id into v_task_id;
  end if;

  return query select v_activity_id, v_task_id;
end;
$$;

revoke all on function public.create_cuaderno_activity(uuid, uuid, text, date, uuid, uuid, uuid, text, text, text, date, boolean, numeric, boolean, integer, numeric, numeric, text, text, text) from public, anon;
grant execute on function public.create_cuaderno_activity(uuid, uuid, text, date, uuid, uuid, uuid, text, text, text, date, boolean, numeric, boolean, integer, numeric, numeric, text, text, text) to authenticated;

create or replace function public.create_cuaderno_activity_with_evidence(
  p_farm_id uuid,
  p_operational_unit_id uuid,
  p_activity_type text,
  p_activity_date date,
  p_pasture_id uuid,
  p_sector_id uuid default null,
  p_lot_id uuid default null,
  p_notes text default null,
  p_incident_category text default null,
  p_priority text default 'medium',
  p_due_date date default null,
  p_create_task boolean default false,
  p_area_hectares numeric default null,
  p_is_partial boolean default false,
  p_cut_number integer default null,
  p_estimated_yield_kg numeric default null,
  p_actual_yield_kg numeric default null,
  p_destination text default null,
  p_weather_notes text default null,
  p_quality_notes text default null,
  p_evidence_asset_ids uuid[] default '{}'::uuid[]
)
returns table(activity_id uuid, task_id uuid, evidence_count integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_activity_id uuid;
  v_task_id uuid;
  v_evidence_count integer := 0;
begin
  if v_actor is null or not public.can_edit_farm(p_farm_id) then
    raise exception 'farm_edit_forbidden';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_evidence_asset_ids, '{}'::uuid[])) as selected(asset_id)
    left join public.evidence_assets asset
      on asset.id = selected.asset_id
     and asset.farm_id = p_farm_id
    where asset.id is null
  ) then
    raise exception 'evidence_farm_forbidden';
  end if;

  select created.activity_id, created.task_id
    into v_activity_id, v_task_id
    from public.create_cuaderno_activity(
      p_farm_id,
      p_operational_unit_id,
      p_activity_type,
      p_activity_date,
      p_pasture_id,
      p_sector_id,
      p_lot_id,
      p_notes,
      p_incident_category,
      p_priority,
      p_due_date,
      p_create_task,
      p_area_hectares,
      p_is_partial,
      p_cut_number,
      p_estimated_yield_kg,
      p_actual_yield_kg,
      p_destination,
      p_weather_notes,
      p_quality_notes
    ) as created;

  insert into public.field_activity_evidence (
    farm_id,
    field_activity_id,
    evidence_asset_id,
    created_by
  )
  select p_farm_id, v_activity_id, selected.asset_id, v_actor
  from unnest(coalesce(p_evidence_asset_ids, '{}'::uuid[])) as selected(asset_id)
  on conflict (field_activity_id, evidence_asset_id) do nothing;

  select count(*)::integer
    into v_evidence_count
    from public.field_activity_evidence link
   where link.farm_id = p_farm_id
     and link.field_activity_id = v_activity_id;

  return query select v_activity_id, v_task_id, v_evidence_count;
end;
$$;

revoke all on function public.create_cuaderno_activity_with_evidence(uuid, uuid, text, date, uuid, uuid, uuid, text, text, text, date, boolean, numeric, boolean, integer, numeric, numeric, text, text, text, uuid[]) from public, anon;
grant execute on function public.create_cuaderno_activity_with_evidence(uuid, uuid, text, date, uuid, uuid, uuid, text, text, text, date, boolean, numeric, boolean, integer, numeric, numeric, text, text, text, uuid[]) to authenticated;
