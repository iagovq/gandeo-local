create table public.accounting_bank_accounts (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  account_id uuid not null,
  name text not null check (char_length(trim(name)) between 2 and 100),
  iban_last4 text check (iban_last4 is null or iban_last4 ~ '^[A-Z0-9]{4}$'),
  currency text not null default 'EUR' check (currency = 'EUR'),
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (id, accounting_entity_id),
  foreign key (account_id, accounting_entity_id)
    references public.accounting_accounts(id, accounting_entity_id) on delete restrict
);

create table public.accounting_bank_transactions (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  bank_account_id uuid not null,
  external_id text,
  booked_on date not null,
  value_on date,
  description text not null check (char_length(trim(description)) between 1 and 500),
  amount_cents bigint not null check (amount_cents <> 0),
  counterparty text,
  raw_source jsonb,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, bank_account_id, external_id),
  unique (id, accounting_entity_id),
  foreign key (bank_account_id, accounting_entity_id)
    references public.accounting_bank_accounts(id, accounting_entity_id) on delete cascade
);

create table public.accounting_bank_match_proposals (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  bank_transaction_id uuid not null,
  open_item_id uuid,
  journal_entry_id uuid,
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  rationale jsonb not null default '{}'::jsonb,
  status text not null default 'proposed' check (status in ('proposed', 'confirmed', 'rejected')),
  confirmed_by uuid references auth.users(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, bank_transaction_id, open_item_id, journal_entry_id),
  foreign key (bank_transaction_id, accounting_entity_id)
    references public.accounting_bank_transactions(id, accounting_entity_id) on delete cascade,
  foreign key (open_item_id, accounting_entity_id)
    references public.accounting_open_items(id, accounting_entity_id) on delete restrict,
  foreign key (journal_entry_id, accounting_entity_id)
    references public.journal_entries(id, accounting_entity_id) on delete restrict,
  check (open_item_id is not null or journal_entry_id is not null),
  check (
    (status = 'confirmed' and confirmed_by is not null and confirmed_at is not null)
    or status <> 'confirmed'
  )
);

create table public.accounting_fixed_assets (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  farm_id uuid,
  asset_account_id uuid not null,
  depreciation_account_id uuid not null,
  accumulated_depreciation_account_id uuid not null,
  name text not null check (char_length(trim(name)) between 2 and 200),
  acquired_on date not null,
  available_for_use_on date not null,
  cost_cents bigint not null check (cost_cents > 0),
  residual_cents bigint not null default 0 check (residual_cents >= 0),
  useful_life_months integer not null check (useful_life_months between 1 and 1200),
  status text not null default 'active' check (status in ('draft', 'active', 'disposed')),
  source_animal_id uuid references public.animals(id) on delete restrict,
  confirmed_by uuid references auth.users(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (id, accounting_entity_id),
  foreign key (accounting_entity_id, farm_id)
    references public.accounting_entity_farms(accounting_entity_id, farm_id),
  foreign key (asset_account_id, accounting_entity_id)
    references public.accounting_accounts(id, accounting_entity_id),
  foreign key (depreciation_account_id, accounting_entity_id)
    references public.accounting_accounts(id, accounting_entity_id),
  foreign key (accumulated_depreciation_account_id, accounting_entity_id)
    references public.accounting_accounts(id, accounting_entity_id),
  check (residual_cents <= cost_cents),
  check (available_for_use_on >= acquired_on),
  check (status = 'draft' or confirmed_by is not null)
);

create table public.accounting_depreciation_schedule (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  fixed_asset_id uuid not null,
  period_id uuid not null,
  amount_cents bigint not null check (amount_cents >= 0),
  journal_entry_id uuid,
  status text not null default 'pending' check (status in ('pending', 'drafted', 'posted', 'skipped')),
  created_at timestamptz not null default now(),
  unique (fixed_asset_id, period_id),
  foreign key (fixed_asset_id, accounting_entity_id)
    references public.accounting_fixed_assets(id, accounting_entity_id) on delete cascade,
  foreign key (period_id, accounting_entity_id)
    references public.accounting_periods(id, accounting_entity_id),
  foreign key (journal_entry_id, accounting_entity_id)
    references public.journal_entries(id, accounting_entity_id)
);

create index accounting_bank_accounts_created_by_idx on public.accounting_bank_accounts (created_by);
create index accounting_bank_transactions_date_idx
  on public.accounting_bank_transactions (bank_account_id, booked_on);
create index accounting_bank_match_transaction_idx on public.accounting_bank_match_proposals (bank_transaction_id);
create index accounting_bank_match_open_item_idx on public.accounting_bank_match_proposals (open_item_id);
create index accounting_bank_match_entry_idx on public.accounting_bank_match_proposals (journal_entry_id);
create index accounting_bank_match_confirmed_by_idx on public.accounting_bank_match_proposals (confirmed_by);
create index accounting_fixed_assets_farm_idx on public.accounting_fixed_assets (farm_id);
create index accounting_fixed_assets_source_animal_idx on public.accounting_fixed_assets (source_animal_id);
create index accounting_fixed_assets_created_by_idx on public.accounting_fixed_assets (created_by);
create index accounting_fixed_assets_confirmed_by_idx on public.accounting_fixed_assets (confirmed_by);
create index accounting_depreciation_period_idx on public.accounting_depreciation_schedule (period_id, status);
create index accounting_depreciation_entry_idx on public.accounting_depreciation_schedule (journal_entry_id);

alter table public.accounting_bank_accounts enable row level security;
alter table public.accounting_bank_transactions enable row level security;
alter table public.accounting_bank_match_proposals enable row level security;
alter table public.accounting_fixed_assets enable row level security;
alter table public.accounting_depreciation_schedule enable row level security;

create policy "Accounting members view bank accounts" on public.accounting_bank_accounts
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage bank accounts" on public.accounting_bank_accounts
for all to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));
create policy "Accounting members view bank transactions" on public.accounting_bank_transactions
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals import bank transactions" on public.accounting_bank_transactions
for insert to authenticated with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));
create policy "Accounting members view bank matches" on public.accounting_bank_match_proposals
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage bank matches" on public.accounting_bank_match_proposals
for all to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));
create policy "Accounting members view fixed assets" on public.accounting_fixed_assets
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage fixed assets" on public.accounting_fixed_assets
for all to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));
create policy "Accounting members view depreciation" on public.accounting_depreciation_schedule
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage depreciation" on public.accounting_depreciation_schedule
for all to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));

grant select, insert, update, delete on public.accounting_bank_accounts,
  public.accounting_bank_match_proposals, public.accounting_fixed_assets,
  public.accounting_depreciation_schedule to authenticated;
grant select, insert on public.accounting_bank_transactions to authenticated;
grant all on public.accounting_bank_accounts, public.accounting_bank_transactions,
  public.accounting_bank_match_proposals, public.accounting_fixed_assets,
  public.accounting_depreciation_schedule to service_role;
