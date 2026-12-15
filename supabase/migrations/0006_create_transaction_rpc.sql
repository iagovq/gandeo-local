drop function if exists public.create_transaction_from_document_for_current_user(uuid,text,date,text,text,text,numeric,text,text);

create function public.create_transaction_from_document_for_current_user(
  target_document_id uuid,
  transaction_type text,
  transaction_date date default null,
  transaction_description text default null,
  transaction_category text default 'other',
  transaction_contact_name text default null,
  transaction_total_amount numeric default null,
  transaction_currency text default 'EUR',
  transaction_notes text default null
)
returns table (
  id uuid,
  farm_id uuid,
  document_id uuid,
  contact_id uuid,
  contact_name text,
  created_by uuid,
  type text,
  status text,
  date date,
  description text,
  category text,
  base_amount numeric,
  tax_amount numeric,
  total_amount numeric,
  currency text,
  notes text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql security definer set search_path = public as $$
declare
  d public.documents%rowtype;
  t public.transactions%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into d from public.documents doc
  where doc.id = target_document_id and exists (
    select 1 from public.farm_members fm
    where fm.farm_id = doc.farm_id and fm.user_id = auth.uid()
      and fm.role in ('owner','admin','member')
  );
  if d.id is null then raise exception 'transaction_permission_denied'; end if;
  if d.status <> 'confirmed' then raise exception 'document_not_confirmed'; end if;
  if exists (select 1 from public.transactions tx where tx.document_id = target_document_id) then
    raise exception 'transaction_already_exists';
  end if;
  if transaction_total_amount is null or transaction_total_amount <= 0 then
    raise exception 'transaction_amount_invalid';
  end if;
  if nullif(trim(transaction_description),'') is null then
    raise exception 'transaction_description_required';
  end if;
  if transaction_type not in ('expense','income') then raise exception 'transaction_type_invalid'; end if;
  if transaction_category not in ('feed','veterinary','medicine','transport','animals','machinery','fuel','insurance','administration','sales','other') then
    raise exception 'transaction_category_invalid';
  end if;
  if transaction_currency is null or upper(trim(transaction_currency)) !~ '^[A-Z]{3}$' then
    raise exception 'transaction_currency_invalid';
  end if;
  insert into public.transactions (
    farm_id, document_id, contact_id, created_by, type, status, date,
    description, category, total_amount, currency, notes
  ) values (
    d.farm_id, d.id, null, auth.uid(), transaction_type, 'confirmed',
    transaction_date, trim(transaction_description), transaction_category,
    transaction_total_amount, upper(trim(transaction_currency)),
    nullif(trim(transaction_notes),'')
  ) returning * into t;
  return query select t.id,t.farm_id,t.document_id,t.contact_id,null::text,
    t.created_by,t.type,t.status,t.date,t.description,t.category,t.base_amount,
    t.tax_amount,t.total_amount,t.currency,t.notes,t.created_at,t.updated_at;
end;
$$;

revoke execute on function public.create_transaction_from_document_for_current_user(uuid,text,date,text,text,text,numeric,text,text) from public;
grant execute on function public.create_transaction_from_document_for_current_user(uuid,text,date,text,text,text,numeric,text,text) to authenticated;
