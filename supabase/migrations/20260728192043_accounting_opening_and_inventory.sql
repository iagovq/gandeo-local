create table public.accounting_opening_imports (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  effective_on date not null,
  source_document_id uuid references public.documents(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'validated', 'confirmed', 'rejected')),
  lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array'),
  debit_cents bigint not null default 0 check (debit_cents >= 0),
  credit_cents bigint not null default 0 check (credit_cents >= 0),
  journal_entry_id uuid,
  validation_errors jsonb not null default '[]'::jsonb,
  created_by uuid not null references auth.users(id) on delete restrict,
  confirmed_by uuid references auth.users(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, accounting_entity_id),
  foreign key (journal_entry_id, accounting_entity_id)
    references public.journal_entries(id, accounting_entity_id),
  check (status <> 'confirmed' or (
    confirmed_by is not null and confirmed_at is not null
    and debit_cents > 0 and debit_cents = credit_cents
    and jsonb_array_length(validation_errors) = 0
  ))
);

create table public.accounting_inventory_items (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  farm_id uuid,
  inventory_account_id uuid not null,
  expense_account_id uuid not null,
  sku text,
  name text not null check (char_length(trim(name)) between 2 and 200),
  category text not null check (category in ('livestock', 'feed', 'supplies', 'other')),
  unit text not null check (unit in ('animal', 'kg', 'litre', 'unit')),
  valuation_method text not null default 'weighted_average'
    check (valuation_method in ('weighted_average', 'fifo', 'specific_identification')),
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, sku),
  unique (id, accounting_entity_id),
  foreign key (accounting_entity_id, farm_id)
    references public.accounting_entity_farms(accounting_entity_id, farm_id),
  foreign key (inventory_account_id, accounting_entity_id)
    references public.accounting_accounts(id, accounting_entity_id),
  foreign key (expense_account_id, accounting_entity_id)
    references public.accounting_accounts(id, accounting_entity_id)
);

create table public.accounting_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  inventory_item_id uuid not null,
  occurred_on date not null,
  movement_type text not null check (movement_type in ('opening', 'purchase', 'birth', 'sale', 'death', 'consumption', 'adjustment')),
  quantity_milliunits bigint not null check (quantity_milliunits <> 0),
  total_cost_cents bigint not null,
  animal_id uuid references public.animals(id) on delete restrict,
  journal_entry_id uuid,
  status text not null default 'draft' check (status in ('draft', 'confirmed', 'posted')),
  created_by uuid not null references auth.users(id) on delete restrict,
  confirmed_by uuid references auth.users(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, accounting_entity_id),
  foreign key (inventory_item_id, accounting_entity_id)
    references public.accounting_inventory_items(id, accounting_entity_id) on delete cascade,
  foreign key (journal_entry_id, accounting_entity_id)
    references public.journal_entries(id, accounting_entity_id),
  check (
    (status = 'draft' and confirmed_by is null and confirmed_at is null)
    or (status <> 'draft' and confirmed_by is not null and confirmed_at is not null)
  )
);

create table public.accounting_inventory_counts (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  inventory_item_id uuid not null,
  counted_on date not null,
  quantity_milliunits bigint not null check (quantity_milliunits >= 0),
  notes text,
  created_by uuid not null references auth.users(id) on delete restrict,
  confirmed_by uuid references auth.users(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, inventory_item_id, counted_on),
  foreign key (inventory_item_id, accounting_entity_id)
    references public.accounting_inventory_items(id, accounting_entity_id)
);

create index accounting_opening_document_idx on public.accounting_opening_imports (source_document_id);
create index accounting_opening_entry_idx on public.accounting_opening_imports (journal_entry_id);
create index accounting_opening_created_by_idx on public.accounting_opening_imports (created_by);
create index accounting_opening_confirmed_by_idx on public.accounting_opening_imports (confirmed_by);
create index accounting_inventory_items_farm_idx on public.accounting_inventory_items (farm_id);
create index accounting_inventory_items_created_by_idx on public.accounting_inventory_items (created_by);
create index accounting_inventory_movements_item_date_idx
  on public.accounting_inventory_movements (inventory_item_id, occurred_on);
create index accounting_inventory_movements_animal_idx on public.accounting_inventory_movements (animal_id);
create index accounting_inventory_movements_entry_idx on public.accounting_inventory_movements (journal_entry_id);
create index accounting_inventory_movements_created_by_idx on public.accounting_inventory_movements (created_by);
create index accounting_inventory_movements_confirmed_by_idx on public.accounting_inventory_movements (confirmed_by);
create index accounting_inventory_counts_item_date_idx
  on public.accounting_inventory_counts (inventory_item_id, counted_on);
create index accounting_inventory_counts_created_by_idx on public.accounting_inventory_counts (created_by);
create index accounting_inventory_counts_confirmed_by_idx on public.accounting_inventory_counts (confirmed_by);

alter table public.accounting_opening_imports enable row level security;
alter table public.accounting_inventory_items enable row level security;
alter table public.accounting_inventory_movements enable row level security;
alter table public.accounting_inventory_counts enable row level security;

create policy "Accounting members view opening imports" on public.accounting_opening_imports
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create opening drafts" on public.accounting_opening_imports
for insert to authenticated with check (
  status = 'draft' and created_by = (select auth.uid())
  and private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor'])
);
create policy "Accounting professionals manage opening imports" on public.accounting_opening_imports
for update to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));
create policy "Accounting members view inventory items" on public.accounting_inventory_items
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage inventory items" on public.accounting_inventory_items
for all to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));
create policy "Accounting members view inventory movements" on public.accounting_inventory_movements
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create inventory drafts" on public.accounting_inventory_movements
for insert to authenticated with check (
  status = 'draft' and created_by = (select auth.uid())
  and private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor'])
);
create policy "Accounting professionals manage inventory movements" on public.accounting_inventory_movements
for update to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));
create policy "Accounting members view inventory counts" on public.accounting_inventory_counts
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create inventory counts" on public.accounting_inventory_counts
for insert to authenticated with check (
  created_by = (select auth.uid())
  and private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor'])
);
create policy "Accounting professionals confirm inventory counts" on public.accounting_inventory_counts
for update to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant']));

grant select, insert, update on public.accounting_opening_imports,
  public.accounting_inventory_movements, public.accounting_inventory_counts to authenticated;
grant select, insert, update, delete on public.accounting_inventory_items to authenticated;
grant all on public.accounting_opening_imports, public.accounting_inventory_items,
  public.accounting_inventory_movements, public.accounting_inventory_counts to service_role;

create or replace function private.close_accounting_period(target_period_id uuid)
returns public.accounting_periods
language plpgsql security definer set search_path = '' as $$
declare
  period_row public.accounting_periods;
  previous_open boolean;
  draft_count integer;
  actor uuid := auth.uid();
  audit_farm uuid;
begin
  select * into period_row from public.accounting_periods where id = target_period_id for update;
  if not found then raise exception 'accounting_period_not_found'; end if;
  if not private.is_accounting_member(period_row.accounting_entity_id, array['holder','accountant']) then
    raise exception 'accounting_close_forbidden';
  end if;
  if period_row.status <> 'open' then raise exception 'accounting_period_already_closed'; end if;
  select exists(
    select 1 from public.accounting_periods
    where accounting_entity_id = period_row.accounting_entity_id
      and ends_on < period_row.starts_on and status = 'open'
  ) into previous_open;
  select count(*) into draft_count from public.journal_entries
    where period_id = period_row.id and status in ('draft','validated');
  if previous_open then raise exception 'accounting_previous_period_open'; end if;
  if draft_count > 0 then raise exception 'accounting_drafts_pending'; end if;
  update public.accounting_periods
    set status = 'closed', closed_at = now(), closed_by = actor
    where id = target_period_id returning * into period_row;
  select farm_id into audit_farm from public.accounting_entity_farms
    where accounting_entity_id = period_row.accounting_entity_id order by created_at limit 1;
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id)
  values(audit_farm, actor, 'user', 'accounting.period.closed', 'accounting_period', period_row.id);
  return period_row;
end;
$$;

create or replace function private.reopen_accounting_period(target_period_id uuid, reason text)
returns public.accounting_periods
language plpgsql security definer set search_path = '' as $$
declare
  period_row public.accounting_periods;
  actor uuid := auth.uid();
  audit_farm uuid;
begin
  select * into period_row from public.accounting_periods where id = target_period_id for update;
  if not found then raise exception 'accounting_period_not_found'; end if;
  if not private.is_accounting_member(period_row.accounting_entity_id, array['holder','accountant']) then
    raise exception 'accounting_reopen_forbidden';
  end if;
  if period_row.status <> 'closed' then raise exception 'accounting_period_not_closed'; end if;
  if char_length(trim(reason)) < 5 then raise exception 'accounting_reopen_reason_invalid'; end if;
  update public.accounting_periods set
    status = 'open', reopened_at = now(), reopened_by = actor,
    reopen_reason = trim(reason), closed_at = null, closed_by = null
    where id = target_period_id returning * into period_row;
  select farm_id into audit_farm from public.accounting_entity_farms
    where accounting_entity_id = period_row.accounting_entity_id order by created_at limit 1;
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(audit_farm, actor, 'user', 'accounting.period.reopened', 'accounting_period',
    period_row.id, jsonb_build_object('reason', trim(reason)));
  return period_row;
end;
$$;

create or replace function public.close_accounting_period(period_id uuid)
returns public.accounting_periods language sql security invoker set search_path = ''
as $$ select private.close_accounting_period(period_id); $$;
create or replace function public.reopen_accounting_period(period_id uuid, reason text)
returns public.accounting_periods language sql security invoker set search_path = ''
as $$ select private.reopen_accounting_period(period_id, reason); $$;

revoke all on function private.close_accounting_period(uuid),
  private.reopen_accounting_period(uuid,text),
  public.close_accounting_period(uuid),
  public.reopen_accounting_period(uuid,text) from public;
grant execute on function private.close_accounting_period(uuid),
  private.reopen_accounting_period(uuid,text) to authenticated, service_role;
grant execute on function public.close_accounting_period(uuid),
  public.reopen_accounting_period(uuid,text) to authenticated;
