-- Update the RPC to accept tax fields

drop function if exists create_transaction_from_document_for_current_user(uuid, text, date, text, text, text, numeric, text, text);

create or replace function create_transaction_from_document_for_current_user(
  target_document_id uuid,
  transaction_type text,
  transaction_date date,
  transaction_description text,
  transaction_category text,
  transaction_contact_name text,
  transaction_base_amount numeric,
  transaction_tax_amount numeric,
  transaction_tax_percentage numeric,
  transaction_total_amount numeric,
  transaction_currency text,
  transaction_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_farm_id uuid;
  v_user_id uuid;
  v_contact_id uuid;
  v_transaction_id uuid;
begin
  -- 1. Obtener el usuario actual
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'unauthorized';
  end if;

  -- 2. Validar que el documento existe, no tiene transaccion, el usuario tiene acceso, y esta confirmado
  select farm_id into v_farm_id
  from documents
  where id = target_document_id
    and status = 'confirmed'
    and transaction_id is null;

  if v_farm_id is null then
    raise exception 'document_not_confirmed';
  end if;

  -- Validar permisos sobre la granja
  if not exists (
    select 1 from farm_members
    where farm_id = v_farm_id and user_id = v_user_id
  ) then
    raise exception 'transaction_permission_denied';
  end if;

  -- 3. Gestionar el contacto si se proporciona
  if transaction_contact_name is null or trim(transaction_contact_name) = '' then
    v_contact_id := null;
  else
    -- Intentar encontrar el contacto
    select id into v_contact_id
    from contacts
    where farm_id = v_farm_id and lower(name) = lower(trim(transaction_contact_name))
    limit 1;

    -- Si no existe, crearlo
    if v_contact_id is null then
      begin
        insert into contacts (farm_id, name, created_by)
        values (v_farm_id, trim(transaction_contact_name), v_user_id)
        returning id into v_contact_id;
      exception
        when others then
          raise exception 'contact_create_failed';
      end;
    end if;
  end if;

  -- 4. Crear la transaccion
  begin
    insert into transactions (
      farm_id,
      document_id,
      contact_id,
      created_by,
      type,
      status,
      date,
      description,
      category,
      base_amount,
      tax_amount,
      tax_percentage,
      total_amount,
      currency,
      notes
    )
    values (
      v_farm_id,
      target_document_id,
      v_contact_id,
      v_user_id,
      transaction_type,
      'confirmed',
      transaction_date,
      transaction_description,
      transaction_category,
      transaction_base_amount,
      transaction_tax_amount,
      transaction_tax_percentage,
      transaction_total_amount,
      transaction_currency,
      transaction_notes
    )
    returning id into v_transaction_id;
  exception
    when unique_violation then
      raise exception 'transaction_already_exists';
    when others then
      raise exception 'transaction_create_failed: %', SQLERRM;
  end;

  -- 5. Vincular el documento a la transaccion
  update documents
  set transaction_id = v_transaction_id
  where id = target_document_id;

  return v_transaction_id;
end;
$$;

-- Add updated permissions (refresh)
notify pgrst, 'reload schema';
