create table public.forecast_scenarios (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  fiscal_year integer not null check (fiscal_year between 2000 and 2200),
  scenario text not null check (scenario in ('conservative','base','favorable')),
  version integer not null check (version > 0),
  status text not null default 'draft' check (status in ('draft','confirmed','archived')),
  parent_version_id uuid references public.forecast_scenarios(id) on delete restrict,
  base_date date not null,
  input_hash text not null check (char_length(input_hash) = 64),
  forecast_engine_version text not null default '1.0.0',
  warnings jsonb not null default '[]'::jsonb,
  created_by uuid not null references auth.users(id) on delete restrict,
  confirmed_by uuid references auth.users(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (accounting_entity_id, fiscal_year, scenario, version),
  unique (id, accounting_entity_id),
  check ((status = 'confirmed' and confirmed_by is not null and confirmed_at is not null) or status <> 'confirmed')
);

create table public.forecast_livestock_assumptions (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  forecast_scenario_id uuid not null unique,
  opening jsonb not null,
  assumptions jsonb not null,
  source_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (forecast_scenario_id, accounting_entity_id)
    references public.forecast_scenarios(id, accounting_entity_id) on delete cascade
);

create table public.forecast_financial_assumptions (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  forecast_scenario_id uuid not null unique,
  assumptions jsonb not null,
  created_at timestamptz not null default now(),
  foreign key (forecast_scenario_id, accounting_entity_id)
    references public.forecast_scenarios(id, accounting_entity_id) on delete cascade
);

create table public.forecast_results (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  forecast_scenario_id uuid not null,
  month_number integer not null check (month_number between 1 and 12),
  result jsonb not null,
  revenue_cents bigint not null,
  expense_cents bigint not null,
  cash_flow_cents bigint not null,
  closing_cash_cents bigint not null,
  created_at timestamptz not null default now(),
  unique (forecast_scenario_id, month_number),
  foreign key (forecast_scenario_id, accounting_entity_id)
    references public.forecast_scenarios(id, accounting_entity_id) on delete cascade
);

create index forecast_scenarios_entity_year_idx on public.forecast_scenarios (accounting_entity_id, fiscal_year, status);
create index forecast_scenarios_parent_idx on public.forecast_scenarios (parent_version_id);
create index forecast_scenarios_created_by_idx on public.forecast_scenarios (created_by);
create index forecast_scenarios_confirmed_by_idx on public.forecast_scenarios (confirmed_by);
create index forecast_livestock_entity_idx on public.forecast_livestock_assumptions (accounting_entity_id);
create index forecast_financial_entity_idx on public.forecast_financial_assumptions (accounting_entity_id);
create index forecast_results_entity_idx on public.forecast_results (accounting_entity_id);

create trigger forecast_scenarios_set_updated_at before update on public.forecast_scenarios
for each row execute function public.set_updated_at();

create or replace function private.guard_confirmed_forecast()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'confirmed' then raise exception 'confirmed_forecast_immutable'; end if;
  return new;
end;
$$;
create trigger guard_confirmed_forecast before update or delete on public.forecast_scenarios
for each row execute function private.guard_confirmed_forecast();

alter table public.forecast_scenarios enable row level security;
alter table public.forecast_livestock_assumptions enable row level security;
alter table public.forecast_financial_assumptions enable row level security;
alter table public.forecast_results enable row level security;

create policy "Accounting members view forecasts" on public.forecast_scenarios for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create forecast drafts" on public.forecast_scenarios for insert to authenticated with check (status='draft' and created_by=(select auth.uid()) and private.is_accounting_member(accounting_entity_id,array['holder','accountant','contributor']));
create policy "Accounting professionals update forecast drafts" on public.forecast_scenarios for update to authenticated using (status='draft' and private.is_accounting_member(accounting_entity_id,array['holder','accountant'])) with check (private.is_accounting_member(accounting_entity_id,array['holder','accountant']));
create policy "Accounting members view livestock assumptions" on public.forecast_livestock_assumptions for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create livestock assumptions" on public.forecast_livestock_assumptions for insert to authenticated with check (private.is_accounting_member(accounting_entity_id,array['holder','accountant','contributor']));
create policy "Accounting members view financial assumptions" on public.forecast_financial_assumptions for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create financial assumptions" on public.forecast_financial_assumptions for insert to authenticated with check (private.is_accounting_member(accounting_entity_id,array['holder','accountant','contributor']));
create policy "Accounting members view forecast results" on public.forecast_results for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create forecast results" on public.forecast_results for insert to authenticated with check (private.is_accounting_member(accounting_entity_id,array['holder','accountant','contributor']));

grant select,insert,update on public.forecast_scenarios to authenticated;
grant select,insert on public.forecast_livestock_assumptions, public.forecast_financial_assumptions, public.forecast_results to authenticated;
grant all on public.forecast_scenarios, public.forecast_livestock_assumptions, public.forecast_financial_assumptions, public.forecast_results to service_role;
