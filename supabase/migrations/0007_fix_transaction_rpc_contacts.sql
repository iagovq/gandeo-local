drop function if exists public.create_transaction_from_document_for_current_user(uuid,text,date,text,text,text,numeric,text,text);

create function public.create_transaction_from_document_for_current_user(
  target_document_id uuid, transaction_type text, transaction_date date default null,
  transaction_description text default null, transaction_category text default 'other',
  transaction_contact_name text default null, transaction_total_amount numeric default null,
  transaction_currency text default 'EUR', transaction_notes text default null
)
returns table (
  id uuid, farm_id uuid, document_id uuid, contact_id uuid, contact_name text,
  created_by uuid, type text, status text, date date, description text,
  category text, base_amount numeric, tax_amount numeric, total_amount numeric,
  currency text, notes text, created_at timestamptz, updated_at timestamptz
)
language plpgsql security definer set search_path = public as $$
declare
  d public.documents%rowtype;
  c public.contacts%rowtype;
  t public.transactions%rowtype;
  normalized_contact_name text := nullif(trim(transaction_contact_name),'');
  normalized_contact_type text := case when transaction_type = 'income' then 'customer' else 'supplier' end;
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
  if normalized_contact_name is not null then
    select * into c from public.contacts existing
    where existing.farm_id = d.farm_id and lower(existing.name) = lower(normalized_contact_name)
    order by existing.created_at asc limit 1;
    if c.id is null then
      insert into public.contacts (farm_id,type,name,created_by)
      values (d.farm_id, normalized_contact_type, normalized_contact_name, auth.uid())
      returning * into c;
    end if;
  end if;
  insert into public.transactions (
    farm_id, document_id, contact_id, created_by, type, status, date,
    description, category, total_amount, currency, notes
  ) values (
    d.farm_id, d.id, c.id, auth.uid(), transaction_type, 'confirmed',
    transaction_date, trim(transaction_description), transaction_category,
    transaction_total_amount, upper(trim(transaction_currency)),
    nullif(trim(transaction_notes),'')
  ) returning * into t;
  return query select t.id,t.farm_id,t.document_id,t.contact_id,c.name,
    t.created_by,t.type,t.status,t.date,t.description,t.category,t.base_amount,
    t.tax_amount,t.total_amount,t.currency,t.notes,t.created_at,t.updated_at;
end;
$$;

revoke execute on function public.create_transaction_from_document_for_current_user(uuid,text,date,text,text,text,numeric,text,text) from public;
grant execute on function public.create_transaction_from_document_for_current_user(uuid,text,date,text,text,text,numeric,text,text) to authenticated;

insert into public.contacts (farm_id,type,name,created_by)
select distinct
  t.farm_id,
  case when t.type = 'income' then 'customer' else 'supplier' end,
  nullif(trim(case when t.type = 'income' then d.customer_name else d.supplier_name end),''),
  t.created_by
from public.transactions t
join public.documents d on d.id = t.document_id and d.farm_id = t.farm_id
where t.contact_id is null
  and nullif(trim(case when t.type = 'income' then d.customer_name else d.supplier_name end),'') is not null
  and not exists (
    select 1 from public.contacts c
    where c.farm_id = t.farm_id
      and lower(c.name) = lower(nullif(trim(case when t.type = 'income' then d.customer_name else d.supplier_name end),''))
  );

update public.transactions t
set contact_id = c.id
from public.documents d
join public.contacts c on c.farm_id = d.farm_id
where t.document_id = d.id
  and t.farm_id = d.farm_id
  and lower(c.name) = lower(nullif(trim(case when t.type = 'income' then d.customer_name else d.supplier_name end),''))
  and t.contact_id is null
  and nullif(trim(case when t.type = 'income' then d.customer_name else d.supplier_name end),'') is not null;

update public.transactions t
set category = 'fuel'
from public.documents d
where t.document_id = d.id
  and t.farm_id = d.farm_id
  and t.category = 'other'
  and lower(concat_ws(' ', d.title, d.supplier_name)) ~ '(combustible|gasóleo|gasoleo|gasoil|diesel|estacion servicio|estación servicio)';

update public.transactions t
set category = 'transport'
from public.documents d
where t.document_id = d.id
  and t.farm_id = d.farm_id
  and t.category = 'other'
  and lower(concat_ws(' ', d.title, d.supplier_name)) ~ '(transporte|porte)';
