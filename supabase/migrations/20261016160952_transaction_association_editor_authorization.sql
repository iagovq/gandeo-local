-- Editors can manage a transaction's animal associations, but the existing
-- direct DELETE policy deliberately remains admin-only. Elevate this one
-- validated replacement instead of broadening table-wide DELETE permissions.
create or replace function public.set_transaction_animals_atomic(p_transaction_id uuid, p_animal_ids uuid[])
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare target public.transactions; selected_ids uuid[]; selected_count integer;
begin
  if auth.uid() is null then raise exception 'unauthenticated' using errcode='42501'; end if;
  select * into target from public.transactions where id=p_transaction_id for update;
  if not found or not public.can_edit_farm(target.farm_id) then
    raise exception 'transaction_permission_denied' using errcode='42501';
  end if;
  -- Freeze active-farm authorization through association writes and strict audit.
  perform public.lock_editable_farm_operation(target.farm_id);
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
