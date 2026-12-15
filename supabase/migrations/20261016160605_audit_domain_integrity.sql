-- Replace associations in one transaction while preserving surviving rows and allocations.
create function public.set_transaction_animals_atomic(p_transaction_id uuid, p_animal_ids uuid[])
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare target public.transactions; selected_ids uuid[]; selected_count integer;
begin
  if auth.uid() is null then raise exception 'unauthenticated' using errcode='42501'; end if;
  select * into target from public.transactions where id=p_transaction_id for update;
  if not found or not public.can_edit_farm(target.farm_id) then
    raise exception 'transaction_permission_denied' using errcode='42501';
  end if;
  select coalesce(array_agg(distinct id), '{}') into selected_ids from unnest(coalesce(p_animal_ids,'{}')) id;
  if cardinality(selected_ids)>5000 or array_position(selected_ids,null) is not null then raise exception 'invalid_animal_selection'; end if;
  perform 1 from public.animals where farm_id=target.farm_id and id=any(selected_ids) order by id for update;
  select count(*) into selected_count from public.animals where farm_id=target.farm_id and id=any(selected_ids) and deleted_at is null;
  if selected_count<>cardinality(selected_ids) then raise exception 'transaction_animal_permission_denied'; end if;
  delete from public.transaction_animals where transaction_id=target.id and farm_id=target.farm_id and not (animal_id=any(selected_ids));
  insert into public.transaction_animals(transaction_id,farm_id,animal_id,created_by)
  select target.id,target.farm_id,id,auth.uid() from unnest(selected_ids) id
  on conflict(transaction_id,animal_id) do nothing;
  insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
  values(target.farm_id,auth.uid(),'user','transaction.animals_updated','transaction',target.id,jsonb_build_object('animalsCount',cardinality(selected_ids)));
end $$;
revoke all on function public.set_transaction_animals_atomic(uuid,uuid[]) from public,anon;
grant execute on function public.set_transaction_animals_atomic(uuid,uuid[]) to authenticated;

create index if not exists milk_settlement_lines_farm_settlement_idx on public.milk_settlement_lines(farm_id,settlement_id);
create index if not exists milk_exclusion_periods_farm_animal_idx on public.milk_exclusion_periods(farm_id,animal_id);
create index if not exists milk_exclusion_periods_farm_treatment_idx on public.milk_exclusion_periods(farm_id,treatment_id);
create index if not exists feed_plan_lines_farm_plan_idx on public.feed_plan_lines(farm_id,feed_plan_id);
create index if not exists milk_delivery_tanks_farm_delivery_idx on public.milk_delivery_tanks(farm_id,delivery_id);
-- animal_feed_overrides already has an index beginning (farm_id, animal_id).

do $$ declare target text; begin
  foreach target in array array['production_cost_profiles','production_cost_entries','support_tickets','lot_sire_exposures','management_alert_preferences','gandino_action_drafts','saved_operational_reports','operational_report_runs'] loop
    if to_regclass('public.'||target) is not null and not exists(select 1 from pg_trigger where tgrelid=to_regclass('public.'||target) and tgname=target||'_identity_guard') then
      execute format('create trigger %I before update on public.%I for each row execute function private.prevent_identity_field_tampering()',target||'_identity_guard',target);
    end if;
  end loop;
end $$;
