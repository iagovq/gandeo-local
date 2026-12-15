-- MCP dairy operations: keep delivery and tank links in one transaction.

create or replace function public.mcp_create_milk_delivery_with_tanks(
  target_farm_id uuid,
  actor_user_id uuid,
  delivery_input jsonb,
  target_tank_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  delivery_id uuid := gen_random_uuid();
  tank_id_value uuid;
begin
  if not exists (
    select 1
    from public.farms
    where id = target_farm_id
      and farm_type = 'dairy_cattle'
  ) then
    raise exception 'dairy_farm_required';
  end if;

  if not exists (
    select 1
    from public.farm_members
    where farm_id = target_farm_id
      and user_id = actor_user_id
      and role in ('owner', 'admin')
  ) then
    raise exception 'farm_permission_denied';
  end if;

  if coalesce(array_length(target_tank_ids, 1), 0) = 0 then
    raise exception 'milk_delivery_tank_required';
  end if;
  if nullif(delivery_input->>'collectedAt', '') is null
    or coalesce((delivery_input->>'liters')::numeric, 0) <= 0 then
    raise exception 'milk_delivery_input_invalid';
  end if;
  if coalesce(nullif(delivery_input->>'status', ''), 'collected') not in ('planned', 'collected') then
    raise exception 'milk_delivery_status_invalid';
  end if;

  insert into public.milk_deliveries(
    id, farm_id, collected_at, liters, buyer_contact_id, operator_name,
    tanker_identifier, receipt_number, temperature_c, visual_inspection,
    cleaning_record, sample_taken, sampler_reference, onsite_inhibitors_status,
    status, created_by, updated_by
  ) values (
    delivery_id, target_farm_id, (delivery_input->>'collectedAt')::timestamptz,
    (delivery_input->>'liters')::numeric, nullif(delivery_input->>'buyerContactId', '')::uuid,
    nullif(trim(delivery_input->>'operatorName'), ''),
    nullif(trim(delivery_input->>'tankerIdentifier'), ''),
    nullif(trim(delivery_input->>'receiptNumber'), ''),
    nullif(delivery_input->>'temperatureC', '')::numeric,
    nullif(trim(delivery_input->>'visualInspection'), ''),
    nullif(trim(delivery_input->>'cleaningRecord'), ''),
    case when delivery_input ? 'sampleTaken' then (delivery_input->>'sampleTaken')::boolean else null end,
    nullif(trim(delivery_input->>'samplerReference'), ''),
    coalesce(nullif(delivery_input->>'inhibitorsStatus', ''), 'not_tested'),
    coalesce(nullif(delivery_input->>'status', ''), 'collected'),
    actor_user_id, actor_user_id
  );

  foreach tank_id_value in array target_tank_ids loop
    if not exists (
      select 1
      from public.dairy_tanks
      where id = tank_id_value
        and farm_id = target_farm_id
        and status = 'active'
    ) then
      raise exception 'milk_delivery_tank_invalid';
    end if;
    insert into public.milk_delivery_tanks(farm_id, delivery_id, tank_id, created_by)
    values(target_farm_id, delivery_id, tank_id_value, actor_user_id);
  end loop;

  return delivery_id;
end;
$$;

revoke all on function public.mcp_create_milk_delivery_with_tanks(uuid, uuid, jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.mcp_create_milk_delivery_with_tanks(uuid, uuid, jsonb, uuid[]) to service_role;
