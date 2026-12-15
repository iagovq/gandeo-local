create table public.financial_data_quality_snapshots (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  period_from date not null,
  period_to date not null,
  score integer not null check (score between 0 and 100),
  level text not null check (level in ('complete','warning','insufficient')),
  issues jsonb not null default '[]'::jsonb,
  posted_entries_only boolean not null check (posted_entries_only),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (id, accounting_entity_id)
);

create table public.financial_report_snapshots (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  quality_snapshot_id uuid not null,
  period_from date not null,
  period_to date not null,
  parameters jsonb not null,
  status text not null default 'draft' check (status in ('draft','issued')),
  source_hash text not null check (char_length(source_hash) = 64),
  generator_version text not null default '1.0.0',
  created_by uuid not null references auth.users(id) on delete restrict,
  issued_by uuid references auth.users(id) on delete restrict,
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, accounting_entity_id),
  foreign key (quality_snapshot_id, accounting_entity_id)
    references public.financial_data_quality_snapshots(id, accounting_entity_id),
  check ((status='issued' and issued_by is not null and issued_at is not null) or status='draft')
);

create index financial_quality_entity_period_idx on public.financial_data_quality_snapshots (accounting_entity_id,period_from,period_to);
create index financial_quality_created_by_idx on public.financial_data_quality_snapshots (created_by);
create index financial_reports_entity_period_idx on public.financial_report_snapshots (accounting_entity_id,period_from,period_to,status);
create index financial_reports_quality_idx on public.financial_report_snapshots (quality_snapshot_id);
create index financial_reports_created_by_idx on public.financial_report_snapshots (created_by);
create index financial_reports_issued_by_idx on public.financial_report_snapshots (issued_by);

alter table public.financial_data_quality_snapshots enable row level security;
alter table public.financial_report_snapshots enable row level security;
create policy "Accounting members view quality snapshots" on public.financial_data_quality_snapshots for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create quality snapshots" on public.financial_data_quality_snapshots for insert to authenticated with check (created_by=(select auth.uid()) and private.is_accounting_member(accounting_entity_id,array['holder','accountant','contributor']));
create policy "Accounting members view report snapshots" on public.financial_report_snapshots for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting contributors create report drafts" on public.financial_report_snapshots for insert to authenticated with check (status='draft' and created_by=(select auth.uid()) and private.is_accounting_member(accounting_entity_id,array['holder','accountant','contributor']));
create policy "Accounting professionals issue reports" on public.financial_report_snapshots for update to authenticated using (status='draft' and private.is_accounting_member(accounting_entity_id,array['holder','accountant'])) with check (private.is_accounting_member(accounting_entity_id,array['holder','accountant']));
grant select,insert on public.financial_data_quality_snapshots to authenticated;
grant select,insert,update on public.financial_report_snapshots to authenticated;
grant all on public.financial_data_quality_snapshots,public.financial_report_snapshots to service_role;
