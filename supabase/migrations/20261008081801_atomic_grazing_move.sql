create function public.create_grazing_occupation_atomic(
  p_farm_id uuid, p_operational_unit_id uuid, p_started_date date,
  p_pasture_id uuid default null, p_sector_id uuid default null, p_lot_id uuid default null,
  p_ended_date date default null, p_status text default 'active', p_notes text default null
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_previous record;
  v_start timestamptz := p_started_date::timestamp at time zone 'UTC';
begin
  if v_actor is null or not public.can_edit_farm(p_farm_id) then raise exception 'farm_permission_denied'; end if;
  if p_started_date is null or (p_ended_date is not null and p_ended_date < p_started_date)
    or p_status not in ('planned','active','completed','cancelled') then raise exception 'occupation_dates_invalid'; end if;
  if not exists(select 1 from public.operational_units where id=p_operational_unit_id and farm_id=p_farm_id)
    then raise exception 'operational_unit_invalid'; end if;
  if p_sector_id is not null and not exists(select 1 from public.pasture_sectors where id=p_sector_id and farm_id=p_farm_id and operational_unit_id=p_operational_unit_id)
    then raise exception 'occupation_sector_invalid'; end if;
  if p_pasture_id is not null and not exists(select 1 from public.pastures where id=p_pasture_id and farm_id=p_farm_id)
    then raise exception 'occupation_pasture_invalid'; end if;
  if p_lot_id is not null and not exists(select 1 from public.lots where id=p_lot_id and farm_id=p_farm_id and status='active')
    then raise exception 'occupation_lot_invalid'; end if;
  -- Serialize occupation transitions per farm; validation/closure/creation/audit share a transaction.
  perform pg_advisory_xact_lock(hashtextextended(p_farm_id::text, 108));
  if p_status='active' and p_ended_date is null and (p_lot_id is not null or p_pasture_id is not null) then
    if exists(select 1 from public.grazing_occupations where farm_id=p_farm_id and status='active' and ended_at is null
      and started_at > v_start and (case when p_lot_id is not null then lot_id=p_lot_id else pasture_id=p_pasture_id end))
      then raise exception 'occupation_chronology_conflict'; end if;
    for v_previous in select id,pasture_id from public.grazing_occupations
      where farm_id=p_farm_id and status='active' and ended_at is null and started_at <= v_start
      and (case when p_lot_id is not null then lot_id=p_lot_id else pasture_id=p_pasture_id end) for update
    loop
      update public.grazing_occupations set ended_at=v_start,status='completed' where id=v_previous.id and farm_id=p_farm_id;
      if v_previous.pasture_id is distinct from p_pasture_id then
        update public.pastures set current_lot_id=null where id=v_previous.pasture_id and farm_id=p_farm_id
          and current_lot_id=p_lot_id;
      end if;
      insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
        values(p_farm_id,v_actor,'user','grazing_occupation.closed_by_move','grazing_occupation',v_previous.id,
          jsonb_build_object('pastureId',v_previous.pasture_id,'replacementPastureId',p_pasture_id,'replacementLotId',p_lot_id,'endedAt',v_start));
    end loop;
  end if;
  insert into public.grazing_occupations(farm_id,operational_unit_id,pasture_id,sector_id,lot_id,started_at,ended_at,status,notes,created_by)
    values(p_farm_id,p_operational_unit_id,p_pasture_id,p_sector_id,p_lot_id,v_start,
      case when p_ended_date is not null then (p_ended_date+1)::timestamp at time zone 'UTC' else null end,
      p_status,nullif(btrim(p_notes),''),v_actor) returning id into v_id;
  if p_status='active' and p_ended_date is null and p_pasture_id is not null then
    update public.pastures set current_lot_id=p_lot_id where id=p_pasture_id and farm_id=p_farm_id;
  end if;
  insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
    values(p_farm_id,v_actor,'user','grazing_occupation.created','grazing_occupation',v_id,
      jsonb_build_object('operationalUnitId',p_operational_unit_id,'pastureId',p_pasture_id,'sectorId',p_sector_id));
  return v_id;
end;
$$;
revoke all on function public.create_grazing_occupation_atomic(uuid,uuid,date,uuid,uuid,uuid,date,text,text) from public,anon;
grant execute on function public.create_grazing_occupation_atomic(uuid,uuid,date,uuid,uuid,uuid,date,text,text) to authenticated;
