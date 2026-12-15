-- Multi-row operational changes either persist completely, including audit, or roll back.
-- Narrow definer only locks the authorized farm: editor roles cannot UPDATE farms under RLS.
create function public.lock_editable_farm_operation(p_farm_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_edit_farm(p_farm_id) then raise exception 'farm_permission_denied'; end if;
  perform 1 from public.farms where id=p_farm_id and deleted_at is null for update;
  if not found then raise exception 'farm_permission_denied'; end if;
end $$;

create function public.retire_animal_atomic(p_farm_id uuid,p_animal_id uuid,p_date date,p_reason text,p_destination text default null,p_notes text default null,p_price numeric default null)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare a public.animals; v_status text; v_draft uuid; v_time timestamptz;
begin
  perform public.lock_editable_farm_operation(p_farm_id);
  select * into a from public.animals where id=p_animal_id and farm_id=p_farm_id and deleted_at is null for update;
  if not found then raise exception 'animal_not_found'; end if;
  if a.status <> 'active' then raise exception 'animal_already_retired'; end if;
  if p_reason is null or p_reason not in ('sold','dead','slaughtered','exported','other') then raise exception 'animal_exit_reason_invalid'; end if;
  if p_date is null or p_date > (now() at time zone 'Europe/Madrid')::date or p_date < coalesce(a.entry_date,a.birth_date,p_date) then raise exception 'animal_exit_date_invalid'; end if;
  if p_price is not null and (p_price<0 or p_price::text in ('NaN','Infinity','-Infinity')) then raise exception 'animal_exit_price_invalid'; end if;
  v_status := case p_reason when 'sold' then 'sold' when 'dead' then 'dead' when 'slaughtered' then 'dead' when 'exported' then 'exported' else 'archived' end;
  -- The selected exit day is inclusive; never close a membership before it began.
  v_time := least(now(), (p_date+1)::timestamp at time zone 'Europe/Madrid');
  if exists(select 1 from public.animal_lot_memberships where farm_id=p_farm_id and animal_id=p_animal_id and left_at is null and joined_at>v_time) then raise exception 'lot_move_date_before_membership'; end if;
  update public.animals set status=v_status,exit_date=p_date,lot_id=null,
    notes=nullif(concat_ws(E'\n',nullif(a.notes,''),nullif(p_notes,'')),'') where id=p_animal_id and farm_id=p_farm_id returning * into a;
  update public.animal_lot_memberships set left_at=v_time where farm_id=p_farm_id and animal_id=p_animal_id and left_at is null;
  insert into public.animal_events(animal_id,farm_id,type,event_date,notes,created_by)
    values(p_animal_id,p_farm_id,'retired',p_date,concat_ws(' | ','Motivo: '||p_reason,case when p_destination is not null then 'Destino: '||p_destination end,p_notes),auth.uid());
  if p_reason='sold' and p_price>0 then
    insert into public.transactions(farm_id,created_by,type,status,date,description,category,total_amount,currency,notes)
      values(p_farm_id,auth.uid(),'income','draft',p_date,'Venta de animal '||a.ear_tag,'sales',round(p_price,2),'EUR',case when p_destination is not null then 'Destino: '||p_destination end) returning id into v_draft;
    insert into public.transaction_animals(transaction_id,farm_id,animal_id,allocation_amount,created_by)
      values(v_draft,p_farm_id,p_animal_id,round(p_price,2),auth.uid());
  end if;
  insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
    values(p_farm_id,auth.uid(),'user','animal.retired','animal',p_animal_id,jsonb_build_object('reason',p_reason,'status',v_status,'exitDate',p_date,'destination',p_destination,'hasSaleDraft',v_draft is not null));
  return jsonb_build_object('animal',to_jsonb(a),'draftTransactionId',v_draft);
end $$;

create function public.assign_animal_lots_atomic(p_farm_id uuid,p_animal_ids uuid[],p_lot_ids uuid[],p_mode text,p_effective_date timestamptz default now())
returns void language plpgsql security invoker set search_path = public as $$
declare v_ids uuid[]; v_lots uuid[]; v_count integer; v_action text;
begin
  perform public.lock_editable_farm_operation(p_farm_id);
  select array_agg(distinct x) into v_ids from unnest(p_animal_ids) x where x is not null;
  select coalesce(array_agg(x order by ord),array[]::uuid[]) into v_lots from (select x,min(ord) ord from unnest(p_lot_ids) with ordinality t(x,ord) where x is not null group by x) s;
  if coalesce(cardinality(v_ids),0)=0 then raise exception 'animal_selection_required'; end if;
  if p_mode is null or p_mode not in ('add','move','update','clear') or (p_mode in ('add','move') and cardinality(v_lots)<>1) or (p_mode='clear' and cardinality(v_lots)<>0) then raise exception 'lot_assignment_invalid'; end if;
  if p_effective_date is null or p_effective_date>now() then raise exception 'lot_move_date_invalid'; end if;
  perform 1 from public.animals where farm_id=p_farm_id and id=any(v_ids) and deleted_at is null and status='active' for update;
  get diagnostics v_count=row_count;
  if v_count<>cardinality(v_ids) then raise exception 'animal_not_active'; end if;
  if exists(select 1 from public.animals where farm_id=p_farm_id and id=any(v_ids) and coalesce(entry_date,birth_date) > (p_effective_date at time zone 'Europe/Madrid')::date) then raise exception 'lot_move_date_invalid'; end if;
  perform 1 from public.lots where farm_id=p_farm_id and id=any(v_lots) and status='active' for update;
  get diagnostics v_count=row_count;
  if v_count<>cardinality(v_lots) then raise exception 'lot_not_found'; end if;
  if exists(select 1 from public.lots where farm_id=p_farm_id and id=any(v_lots) and management_family<>'other' group by management_family having count(*)>1) then raise exception 'lot_family_conflict'; end if;
  if p_mode='add' and exists(select 1 from public.animal_lot_memberships m join public.lots l on l.id=m.lot_id and l.farm_id=m.farm_id join public.lots target on target.id=v_lots[1] and target.farm_id=p_farm_id where m.farm_id=p_farm_id and m.animal_id=any(v_ids) and m.left_at is null and m.lot_id<>target.id and l.management_family=target.management_family and target.management_family<>'other') then raise exception 'lot_family_conflict'; end if;
  if exists(select 1 from public.animal_lot_memberships m where m.farm_id=p_farm_id and m.animal_id=any(v_ids) and m.left_at is null and m.joined_at>p_effective_date) then raise exception 'lot_move_date_before_membership'; end if;
  if p_mode<>'clear' and exists(
    select 1 from public.animal_lot_memberships m
    join public.lots old_l on old_l.id=m.lot_id and old_l.farm_id=m.farm_id
    join public.lots new_l on new_l.farm_id=p_farm_id and new_l.id=any(v_lots)
      and (new_l.id=m.lot_id or (new_l.management_family<>'other' and new_l.management_family=old_l.management_family))
    where m.farm_id=p_farm_id and m.animal_id=any(v_ids) and m.left_at is not null and m.left_at>p_effective_date
  ) then raise exception 'lot_move_history_conflict'; end if;
  -- Closing only replaced management families preserves memberships in other families.
  update public.animal_lot_memberships m set left_at=p_effective_date where m.farm_id=p_farm_id and m.animal_id=any(v_ids) and m.left_at is null and not(m.lot_id=any(v_lots))
    and (p_mode='clear' or (p_mode in ('move','update') and exists(select 1 from public.lots old_l join public.lots new_l on new_l.management_family=old_l.management_family and new_l.management_family<>'other' where old_l.id=m.lot_id and old_l.farm_id=p_farm_id and new_l.farm_id=p_farm_id and new_l.id=any(v_lots))));
  insert into public.animal_lot_memberships(farm_id,animal_id,lot_id,joined_at,created_by)
    select p_farm_id,a,l,p_effective_date,auth.uid() from unnest(v_ids) a cross join unnest(v_lots) l where not exists(select 1 from public.animal_lot_memberships m where m.farm_id=p_farm_id and m.animal_id=a and m.lot_id=l and m.left_at is null);
  update public.animals set lot_id=v_lots[1] where farm_id=p_farm_id and id=any(v_ids);
  v_action:=case p_mode when 'clear' then 'animal.bulk_lots_cleared' when 'add' then 'animal.bulk_lot_added' when 'move' then 'animal.bulk_lot_moved' else 'animal.lots_updated' end;
  insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
    values(p_farm_id,auth.uid(),'user',v_action,'animal',case when p_mode='update' and cardinality(v_ids)=1 then v_ids[1] end,jsonb_build_object('animalIds',v_ids,'lotIds',v_lots,'effectiveDate',p_effective_date));
end $$;

-- Keep callers of the established RPC inside the same validation and audit boundary.
create or replace function public.move_animals_between_lots(p_farm_id uuid,p_animal_ids uuid[],p_target_lot_id uuid,p_effective_date timestamptz default now())
returns jsonb language plpgsql security invoker set search_path=public as $$
begin
  perform public.assign_animal_lots_atomic(p_farm_id,p_animal_ids,array[p_target_lot_id],'move',p_effective_date);
  return jsonb_build_object('moved_count',cardinality(p_animal_ids),'effective_date',p_effective_date);
end $$;

create function public.assign_lot_to_pasture_atomic(p_farm_id uuid,p_pasture_id uuid,p_lot_id uuid,p_start_date date,p_notes text default null)
returns jsonb language plpgsql security invoker set search_path=public as $$
declare r public.pasture_rotations;
begin
  perform public.lock_editable_farm_operation(p_farm_id);
  perform 1 from public.pastures where id=p_pasture_id and farm_id=p_farm_id for update;
  if not found then raise exception 'pasture_not_found'; end if;
  perform 1 from public.lots where id=p_lot_id and farm_id=p_farm_id and status='active' for update;
  if not found then raise exception 'lot_not_found'; end if;
  if p_start_date is null or p_start_date>(now() at time zone 'Europe/Madrid')::date then raise exception 'pasture_rotation_date_invalid'; end if;
  -- Date-only histories cannot represent replacing a same-day occupancy without destroying it.
  if exists(select 1 from public.pasture_rotations where farm_id=p_farm_id and (lot_id=p_lot_id or pasture_id=p_pasture_id) and (end_date is null or end_date>=p_start_date) and start_date>=p_start_date) then raise exception 'pasture_rotation_chronology_conflict'; end if;
  update public.pastures set current_lot_id=null where farm_id=p_farm_id and current_lot_id=p_lot_id;
  update public.pasture_rotations set end_date=p_start_date-1 where farm_id=p_farm_id and (lot_id=p_lot_id or pasture_id=p_pasture_id) and (end_date is null or end_date>=p_start_date);
  insert into public.pasture_rotations(farm_id,pasture_id,lot_id,start_date,notes,created_by)
    values(p_farm_id,p_pasture_id,p_lot_id,p_start_date,nullif(btrim(p_notes),''),auth.uid()) returning * into r;
  update public.pastures set current_lot_id=p_lot_id where id=p_pasture_id and farm_id=p_farm_id;
  insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
    values(p_farm_id,auth.uid(),'user','pasture.rotation_created','pasture_rotation',r.id,jsonb_build_object('pastureId',p_pasture_id,'lotId',p_lot_id));
  return to_jsonb(r);
end $$;

create function public.assign_feed_atomic(p_farm_id uuid,p_kind text,p_target_id uuid,p_reference_id uuid,p_start_date date,p_end_date date default null,p_replace boolean default false,p_quantity numeric default null,p_reason text default null)
returns jsonb language plpgsql security invoker set search_path=public as $$
declare v_table text; v_target_column text; v_reference_column text; v_action text; v_entity text; v_result jsonb; v_conflict boolean; v_replaced integer:=0;
begin
  perform public.lock_editable_farm_operation(p_farm_id);
  if p_kind is null or p_kind not in ('animal','lot','override') then raise exception 'feed_assignment_kind_invalid'; end if;
  if p_start_date is null or p_end_date<p_start_date then raise exception 'feed_assignment_dates_invalid'; end if;
  if p_kind='lot' then
    perform 1 from public.lots where id=p_target_id and farm_id=p_farm_id and status='active' for update;
    if not found then raise exception 'lot_not_found'; end if;
  else
    perform 1 from public.animals where id=p_target_id and farm_id=p_farm_id and status='active' and deleted_at is null for update;
    if not found then raise exception 'animal_not_active'; end if;
  end if;
  if p_kind='override' then
    perform 1 from public.feed_products where id=p_reference_id and farm_id=p_farm_id for share;
    if not found then raise exception 'feed_product_required'; end if;
    if p_quantity is null or p_quantity<=0 or p_quantity::text in ('NaN','Infinity','-Infinity') then raise exception 'feed_plan_quantity_invalid'; end if;
    v_table:='animal_feed_overrides'; v_reference_column:='feed_product_id'; v_action:='animal_feed.override_created'; v_entity:='animal_feed_override';
  else
    perform 1 from public.feed_plans where id=p_reference_id and farm_id=p_farm_id and active for share;
    if not found then raise exception 'feed_plan_required'; end if;
    v_table:=case p_kind when 'lot' then 'feed_plan_lot_assignments' else 'animal_feed_assignments' end;
    v_reference_column:='feed_plan_id'; v_action:=case p_kind when 'lot' then 'feed_plan.lot_assignment_created' else 'animal_feed.assignment_created' end;
    v_entity:=case p_kind when 'lot' then 'feed_plan_lot_assignment' else 'animal_feed_assignment' end;
  end if;
  v_target_column:=case p_kind when 'lot' then 'lot_id' else 'animal_id' end;
  -- SQL identifiers below come exclusively from the closed kind mapping above.
  if coalesce(p_replace,false) then
    execute format('select exists(select 1 from public.%I where farm_id=$1 and %I=$2 and start_date=$3 and (end_date is null or end_date >= $3))',v_table,v_target_column) into v_conflict using p_farm_id,p_target_id,p_start_date;
    if v_conflict then raise exception 'feed_assignment_same_day_conflict'; end if;
    execute format('update public.%I set end_date=$3-1 where farm_id=$1 and %I=$2 and start_date<$3 and (end_date is null or end_date >= $3)',v_table,v_target_column) using p_farm_id,p_target_id,p_start_date;
    get diagnostics v_replaced=row_count;
  end if;
  if p_kind='override' then
    insert into public.animal_feed_overrides(farm_id,animal_id,feed_product_id,start_date,end_date,quantity_kg_per_day,reason,created_by)
      values(p_farm_id,p_target_id,p_reference_id,p_start_date,p_end_date,p_quantity,nullif(btrim(p_reason),''),auth.uid()) returning to_jsonb(animal_feed_overrides.*) into v_result;
  else
    execute format('insert into public.%I(farm_id,%I,%I,start_date,end_date,created_by) values($1,$2,$3,$4,$5,auth.uid()) returning to_jsonb(%I.*)',v_table,v_target_column,v_reference_column,v_table)
      into v_result using p_farm_id,p_target_id,p_reference_id,p_start_date,p_end_date;
  end if;
  insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
    values(p_farm_id,auth.uid(),'user',v_action,v_entity,(v_result->>'id')::uuid,jsonb_build_object('targetId',p_target_id,'referenceId',p_reference_id,'replacedCount',v_replaced));
  return v_result;
end $$;

revoke all on function public.lock_editable_farm_operation(uuid) from public,anon;
revoke all on function public.retire_animal_atomic(uuid,uuid,date,text,text,text,numeric) from public,anon;
revoke all on function public.assign_animal_lots_atomic(uuid,uuid[],uuid[],text,timestamptz) from public,anon;
revoke all on function public.move_animals_between_lots(uuid,uuid[],uuid,timestamptz) from public,anon;
revoke all on function public.assign_lot_to_pasture_atomic(uuid,uuid,uuid,date,text) from public,anon;
revoke all on function public.assign_feed_atomic(uuid,text,uuid,uuid,date,date,boolean,numeric,text) from public,anon;
grant execute on function public.lock_editable_farm_operation(uuid) to authenticated;
grant execute on function public.retire_animal_atomic(uuid,uuid,date,text,text,text,numeric) to authenticated;
grant execute on function public.assign_animal_lots_atomic(uuid,uuid[],uuid[],text,timestamptz) to authenticated;
grant execute on function public.move_animals_between_lots(uuid,uuid[],uuid,timestamptz) to authenticated;
grant execute on function public.assign_lot_to_pasture_atomic(uuid,uuid,uuid,date,text) to authenticated;
grant execute on function public.assign_feed_atomic(uuid,text,uuid,uuid,date,date,boolean,numeric,text) to authenticated;
