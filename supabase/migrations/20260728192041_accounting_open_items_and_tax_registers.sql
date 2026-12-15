create table public.accounting_open_items (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  journal_entry_id uuid not null,
  journal_line_id uuid not null references public.journal_lines(id) on delete restrict,
  contact_id uuid references public.contacts(id) on delete restrict,
  item_type text not null check (item_type in ('receivable', 'payable')),
  issued_on date not null,
  due_on date not null,
  original_cents bigint not null check (original_cents > 0),
  settled_cents bigint not null default 0 check (settled_cents >= 0),
  status text not null default 'open' check (status in ('open', 'partial', 'settled', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (accounting_entity_id, journal_line_id),
  unique (id, accounting_entity_id),
  foreign key (journal_entry_id, accounting_entity_id)
    references public.journal_entries(id, accounting_entity_id) on delete restrict,
  check (due_on >= issued_on),
  check (settled_cents <= original_cents)
);

create table public.accounting_settlements (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  open_item_id uuid not null,
  journal_entry_id uuid not null,
  settled_on date not null,
  amount_cents bigint not null check (amount_cents > 0),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, open_item_id, journal_entry_id),
  foreign key (open_item_id, accounting_entity_id)
    references public.accounting_open_items(id, accounting_entity_id) on delete restrict,
  foreign key (journal_entry_id, accounting_entity_id)
    references public.journal_entries(id, accounting_entity_id) on delete restrict
);

create table public.accounting_tax_register_entries (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  journal_entry_id uuid not null,
  journal_line_id uuid not null references public.journal_lines(id) on delete restrict,
  tax_code_id uuid not null,
  invoice_date date not null,
  invoice_number text,
  direction text not null check (direction in ('input', 'output')),
  base_cents bigint not null check (base_cents >= 0),
  tax_cents bigint not null check (tax_cents >= 0),
  deductible_basis_points integer not null default 10000
    check (deductible_basis_points between 0 and 10000),
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, journal_line_id),
  foreign key (journal_entry_id, accounting_entity_id)
    references public.journal_entries(id, accounting_entity_id) on delete restrict,
  foreign key (tax_code_id, accounting_entity_id)
    references public.accounting_tax_codes(id, accounting_entity_id) on delete restrict
);

create index accounting_open_items_due_idx
  on public.accounting_open_items (accounting_entity_id, item_type, status, due_on);
create index accounting_open_items_contact_idx on public.accounting_open_items (contact_id);
create index accounting_settlements_item_idx on public.accounting_settlements (open_item_id);
create index accounting_settlements_entry_idx on public.accounting_settlements (journal_entry_id);
create index accounting_settlements_created_by_idx on public.accounting_settlements (created_by);
create index accounting_tax_register_date_idx
  on public.accounting_tax_register_entries (accounting_entity_id, direction, invoice_date);
create index accounting_tax_register_entry_idx on public.accounting_tax_register_entries (journal_entry_id);
create index accounting_tax_register_tax_code_idx on public.accounting_tax_register_entries (tax_code_id);

create trigger accounting_open_items_set_updated_at
before update on public.accounting_open_items
for each row execute function public.set_updated_at();

alter table public.accounting_open_items enable row level security;
alter table public.accounting_settlements enable row level security;
alter table public.accounting_tax_register_entries enable row level security;

create policy "Accounting members view open items" on public.accounting_open_items
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage open items" on public.accounting_open_items
for all to authenticated
using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));
create policy "Accounting members view settlements" on public.accounting_settlements
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals create settlements" on public.accounting_settlements
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and private.is_accounting_member(accounting_entity_id, array['holder','accountant'])
);
create policy "Accounting members view tax register" on public.accounting_tax_register_entries
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage tax register" on public.accounting_tax_register_entries
for all to authenticated
using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));

grant select, insert, update, delete on public.accounting_open_items to authenticated;
grant select, insert on public.accounting_settlements to authenticated;
grant select, insert, update, delete on public.accounting_tax_register_entries to authenticated;
grant all on public.accounting_open_items, public.accounting_settlements,
  public.accounting_tax_register_entries to service_role;
