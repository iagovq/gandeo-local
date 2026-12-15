create table public.accounting_sequences (
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  fiscal_year_id uuid not null references public.accounting_fiscal_years(id) on delete cascade,
  last_entry_number bigint not null default 0 check (last_entry_number >= 0),
  primary key (accounting_entity_id, fiscal_year_id)
);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  fiscal_year_id uuid not null,
  period_id uuid not null,
  entry_date date not null,
  description text not null check (char_length(trim(description)) between 3 and 500),
  status text not null default 'draft' check (status in ('draft','validated','posted','reversed')),
  source_type text not null default 'manual' check (source_type in ('manual','transaction','document','bank','depreciation','opening')),
  entry_number bigint,
  reversal_of_entry_id uuid references public.journal_entries(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  posted_by uuid references auth.users(id) on delete restrict,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, accounting_entity_id),
  unique (accounting_entity_id, fiscal_year_id, entry_number),
  foreign key (fiscal_year_id, accounting_entity_id) references public.accounting_fiscal_years(id, accounting_entity_id),
  foreign key (period_id, accounting_entity_id) references public.accounting_periods(id, accounting_entity_id)
);

create table public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  journal_entry_id uuid not null,
  account_id uuid not null,
  farm_id uuid,
  line_number integer not null check (line_number > 0),
  description text check (description is null or char_length(description) <= 500),
  debit_cents bigint not null default 0 check (debit_cents >= 0),
  credit_cents bigint not null default 0 check (credit_cents >= 0),
  tax_code_id uuid,
  contact_id uuid references public.contacts(id) on delete restrict,
  animal_id uuid references public.animals(id) on delete restrict,
  lot_id uuid references public.lots(id) on delete restrict,
  due_date date,
  created_at timestamptz not null default now(),
  unique (journal_entry_id, line_number),
  check ((debit_cents > 0 and credit_cents = 0) or (credit_cents > 0 and debit_cents = 0)),
  foreign key (journal_entry_id, accounting_entity_id) references public.journal_entries(id, accounting_entity_id) on delete cascade,
  foreign key (account_id, accounting_entity_id) references public.accounting_accounts(id, accounting_entity_id),
  foreign key (accounting_entity_id, farm_id) references public.accounting_entity_farms(accounting_entity_id, farm_id),
  foreign key (tax_code_id, accounting_entity_id) references public.accounting_tax_codes(id, accounting_entity_id)
);

create table public.journal_entry_sources (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  journal_entry_id uuid not null,
  source_type text not null check (source_type in ('transaction','document','bank_transaction','fixed_asset','inventory_valuation')),
  source_id uuid not null,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, source_type, source_id),
  foreign key (journal_entry_id, accounting_entity_id) references public.journal_entries(id, accounting_entity_id) on delete cascade
);

create index journal_entries_period_status_idx on public.journal_entries (period_id, status, entry_date);
create index journal_entries_created_by_idx on public.journal_entries (created_by);
create index journal_entries_posted_by_idx on public.journal_entries (posted_by);
create index journal_entries_reversal_idx on public.journal_entries (reversal_of_entry_id);
create index journal_lines_account_idx on public.journal_lines (account_id, journal_entry_id);
create index journal_lines_farm_idx on public.journal_lines (farm_id);
create index journal_lines_tax_idx on public.journal_lines (tax_code_id);
create index journal_lines_contact_idx on public.journal_lines (contact_id);
create index journal_lines_animal_idx on public.journal_lines (animal_id);
create index journal_lines_lot_idx on public.journal_lines (lot_id);
create index journal_sources_entry_idx on public.journal_entry_sources (journal_entry_id);

create trigger journal_entries_set_updated_at before update on public.journal_entries
for each row execute function public.set_updated_at();

create or replace function private.guard_journal_immutability()
returns trigger language plpgsql set search_path = '' as $$
declare parent_status text;
begin
  if current_setting('gandeo.accounting_internal', true) = 'on' then return coalesce(new, old); end if;
  if tg_table_name = 'journal_entries' and old.status in ('posted','reversed') then
    raise exception 'accounting_entry_immutable';
  end if;
  if tg_table_name = 'journal_lines' then
    select status into parent_status from public.journal_entries where id = old.journal_entry_id;
    if parent_status in ('posted','reversed') then raise exception 'accounting_entry_immutable'; end if;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger guard_journal_entries before update or delete on public.journal_entries
for each row execute function private.guard_journal_immutability();
create trigger guard_journal_lines before update or delete on public.journal_lines
for each row execute function private.guard_journal_immutability();

alter table public.accounting_sequences enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;
alter table public.journal_entry_sources enable row level security;

create policy "Accounting members view sequences" on public.accounting_sequences for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting members view journal" on public.journal_entries for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create drafts" on public.journal_entries for insert to authenticated with check (status = 'draft' and created_by = (select auth.uid()) and private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor']));
create policy "Accounting contributors edit drafts" on public.journal_entries for update to authenticated using (status in ('draft','validated') and private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor'])) with check (status in ('draft','validated') and private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor']));
create policy "Accounting contributors delete drafts" on public.journal_entries for delete to authenticated using (status = 'draft' and private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor']));
create policy "Accounting members view journal lines" on public.journal_lines for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create journal lines" on public.journal_lines for insert to authenticated with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor']));
create policy "Accounting contributors edit journal lines" on public.journal_lines for update to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor'])) with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor']));
create policy "Accounting contributors delete journal lines" on public.journal_lines for delete to authenticated using (private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor']));
create policy "Accounting members view journal sources" on public.journal_entry_sources for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create journal sources" on public.journal_entry_sources for insert to authenticated with check (private.is_accounting_member(accounting_entity_id, array['holder','accountant','contributor']));

grant select on public.accounting_sequences to authenticated;
grant select, insert, update, delete on public.journal_entries to authenticated;
grant select, insert, update, delete on public.journal_lines to authenticated;
grant select, insert on public.journal_entry_sources to authenticated;
grant all on public.accounting_sequences, public.journal_entries, public.journal_lines, public.journal_entry_sources to service_role;

create or replace function private.post_journal_entry(target_entry_id uuid)
returns public.journal_entries
language plpgsql security definer set search_path = '' as $$
declare entry_row public.journal_entries; period_row public.accounting_periods; debit_total bigint; credit_total bigint; next_number bigint; actor uuid := auth.uid(); audit_farm uuid;
begin
  if actor is null then raise exception 'accounting_unauthorized'; end if;
  select * into entry_row from public.journal_entries where id = target_entry_id for update;
  if not found then raise exception 'accounting_entry_not_found'; end if;
  if not private.is_accounting_member(entry_row.accounting_entity_id, array['holder','accountant']) then raise exception 'accounting_post_forbidden'; end if;
  if entry_row.status not in ('draft','validated') then raise exception 'accounting_entry_immutable'; end if;
  select * into period_row from public.accounting_periods where id = entry_row.period_id for update;
  if period_row.status <> 'open' then raise exception 'accounting_period_closed'; end if;
  select coalesce(sum(debit_cents),0), coalesce(sum(credit_cents),0) into debit_total, credit_total from public.journal_lines where journal_entry_id = target_entry_id;
  if debit_total <= 0 or debit_total <> credit_total then raise exception 'accounting_entry_unbalanced'; end if;
  insert into public.accounting_sequences(accounting_entity_id,fiscal_year_id,last_entry_number) values(entry_row.accounting_entity_id,entry_row.fiscal_year_id,1)
  on conflict(accounting_entity_id,fiscal_year_id) do update set last_entry_number=accounting_sequences.last_entry_number+1 returning last_entry_number into next_number;
  perform set_config('gandeo.accounting_internal','on',true);
  update public.journal_entries set status='posted',entry_number=next_number,posted_by=actor,posted_at=now() where id=target_entry_id returning * into entry_row;
  select farm_id into audit_farm from public.accounting_entity_farms where accounting_entity_id=entry_row.accounting_entity_id order by created_at limit 1;
  insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata) values(audit_farm,actor,'user','accounting.entry.posted','journal_entry',entry_row.id,jsonb_build_object('entryNumber',next_number));
  return entry_row;
end;
$$;

create or replace function private.reverse_journal_entry(target_entry_id uuid, reversal_date date, reversal_reason text)
returns public.journal_entries language plpgsql security definer set search_path = '' as $$
declare original public.journal_entries; reversal public.journal_entries; target_period uuid; actor uuid := auth.uid();
begin
  select * into original from public.journal_entries where id=target_entry_id for update;
  if not found or original.status <> 'posted' then raise exception 'accounting_entry_not_posted'; end if;
  if not private.is_accounting_member(original.accounting_entity_id,array['holder','accountant']) then raise exception 'accounting_reverse_forbidden'; end if;
  if char_length(trim(reversal_reason)) < 3 then raise exception 'accounting_reversal_reason_invalid'; end if;
  select id into target_period from public.accounting_periods where accounting_entity_id=original.accounting_entity_id and reversal_date between starts_on and ends_on and status='open';
  if target_period is null then raise exception 'accounting_period_closed'; end if;
  insert into public.journal_entries(accounting_entity_id,fiscal_year_id,period_id,entry_date,description,status,source_type,reversal_of_entry_id,created_by)
  values(original.accounting_entity_id,original.fiscal_year_id,target_period,reversal_date,'Reversión: '||trim(reversal_reason),'draft','manual',original.id,actor) returning * into reversal;
  insert into public.journal_lines(accounting_entity_id,journal_entry_id,account_id,farm_id,line_number,description,debit_cents,credit_cents,tax_code_id,contact_id,animal_id,lot_id,due_date)
  select accounting_entity_id,reversal.id,account_id,farm_id,line_number,description,credit_cents,debit_cents,tax_code_id,contact_id,animal_id,lot_id,due_date from public.journal_lines where journal_entry_id=original.id;
  reversal := private.post_journal_entry(reversal.id);
  perform set_config('gandeo.accounting_internal','on',true);
  update public.journal_entries set status='reversed' where id=original.id;
  return reversal;
end;
$$;

create or replace function public.post_journal_entry(entry_id uuid) returns public.journal_entries language sql security invoker set search_path='' as $$ select private.post_journal_entry(entry_id); $$;
create or replace function public.reverse_journal_entry(entry_id uuid,reversal_date date,reversal_reason text) returns public.journal_entries language sql security invoker set search_path='' as $$ select private.reverse_journal_entry(entry_id,reversal_date,reversal_reason); $$;
revoke all on function private.post_journal_entry(uuid), private.reverse_journal_entry(uuid,date,text), public.post_journal_entry(uuid), public.reverse_journal_entry(uuid,date,text) from public;
grant execute on function private.post_journal_entry(uuid), private.reverse_journal_entry(uuid,date,text) to authenticated, service_role;
grant execute on function public.post_journal_entry(uuid), public.reverse_journal_entry(uuid,date,text) to authenticated;
