create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  type text not null default 'supplier',
  name text not null,
  tax_id text null,
  email text null,
  phone text null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contacts_type_check check (type in ('supplier', 'customer', 'both', 'other'))
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  document_id uuid null references public.documents(id) on delete set null,
  contact_id uuid null references public.contacts(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete cascade,
  type text not null,
  status text not null default 'draft',
  date date null,
  description text not null,
  category text not null default 'other',
  base_amount numeric(12,2) null,
  tax_amount numeric(12,2) null,
  total_amount numeric(12,2) not null,
  currency text not null default 'EUR',
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transactions_type_check check (type in ('expense', 'income')),
  constraint transactions_status_check check (status in ('draft', 'confirmed', 'rejected')),
  constraint transactions_category_check check (category in ('feed', 'veterinary', 'medicine', 'transport', 'animals', 'machinery', 'fuel', 'insurance', 'administration', 'sales', 'other')),
  constraint transactions_total_amount_check check (total_amount > 0),
  constraint transactions_base_amount_check check (base_amount is null or base_amount >= 0),
  constraint transactions_tax_amount_check check (tax_amount is null or tax_amount >= 0),
  constraint transactions_currency_check check (currency ~ '^[A-Z]{3}$')
);

create index contacts_farm_id_name_idx on public.contacts(farm_id, lower(name));
create index transactions_farm_id_date_idx on public.transactions(farm_id, date desc nulls last, created_at desc);
create index transactions_document_id_idx on public.transactions(document_id);
create unique index transactions_document_id_unique_idx
on public.transactions(document_id)
where document_id is not null;

create trigger contacts_set_updated_at
before update on public.contacts
for each row execute function public.set_updated_at();

create trigger transactions_set_updated_at
before update on public.transactions
for each row execute function public.set_updated_at();

create function public.ensure_transaction_refs_match_farm()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.document_id is not null and not exists (
    select 1
    from public.documents d
    where d.id = new.document_id
      and d.farm_id = new.farm_id
  ) then
    raise exception 'Document does not belong to transaction farm';
  end if;

  if new.contact_id is not null and not exists (
    select 1
    from public.contacts c
    where c.id = new.contact_id
      and c.farm_id = new.farm_id
  ) then
    raise exception 'Contact does not belong to transaction farm';
  end if;

  return new;
end;
$$;

revoke execute on function public.ensure_transaction_refs_match_farm() from public;

create trigger transactions_refs_match_farm
before insert or update on public.transactions
for each row execute function public.ensure_transaction_refs_match_farm();

alter table public.contacts enable row level security;
alter table public.transactions enable row level security;

grant select, insert, update, delete on public.contacts to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;

create policy "Farm members can view contacts"
on public.contacts
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create contacts"
on public.contacts
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update contacts"
on public.contacts
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete contacts"
on public.contacts
for delete
to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm members can view transactions"
on public.transactions
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create transactions"
on public.transactions
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update transactions"
on public.transactions
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete transactions"
on public.transactions
for delete
to authenticated
using (public.is_farm_admin(farm_id));
