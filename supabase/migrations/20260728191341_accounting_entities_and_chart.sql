create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create table public.accounting_entities (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null check (char_length(trim(legal_name)) between 2 and 200),
  tax_identifier text check (
    tax_identifier is null or char_length(trim(tax_identifier)) between 3 and 30
  ),
  currency text not null default 'EUR' check (currency = 'EUR'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.accounting_entity_farms (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, farm_id)
);

create table public.accounting_members (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (accounting_entity_id, user_id),
  constraint accounting_members_role_check check (
    role in ('holder', 'accountant', 'contributor', 'viewer')
  )
);

create table public.accounting_chart_versions (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  framework text not null default 'PGC_PYMES',
  version text not null,
  effective_from date not null,
  normative_reference text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, framework, version)
);

create table public.accounting_accounts (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  chart_version_id uuid not null references public.accounting_chart_versions(id) on delete restrict,
  code text not null check (code ~ '^[0-9]{1,12}$'),
  name text not null check (char_length(trim(name)) between 2 and 200),
  account_type text not null check (
    account_type in ('equity', 'asset', 'liability', 'expense', 'income')
  ),
  normal_balance text not null check (normal_balance in ('debit', 'credit')),
  normative boolean not null default false,
  active boolean not null default true,
  parent_account_id uuid references public.accounting_accounts(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (accounting_entity_id, code),
  unique (id, accounting_entity_id)
);

create table public.accounting_policies (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  policy_key text not null check (
    policy_key in (
      'inventory', 'livestock_classification', 'depreciation',
      'impairment', 'accruals', 'subsidies'
    )
  ),
  version integer not null check (version > 0),
  policy_value jsonb not null,
  confirmed_by uuid not null references auth.users(id) on delete restrict,
  confirmed_at timestamptz not null default now(),
  superseded_at timestamptz,
  unique (accounting_entity_id, policy_key, version)
);

create table public.accounting_fiscal_years (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  fiscal_year integer not null check (fiscal_year between 2000 and 2200),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  closed_by uuid references auth.users(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, fiscal_year),
  unique (id, accounting_entity_id),
  check (ends_on >= starts_on)
);

create table public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  fiscal_year_id uuid not null,
  period_number integer not null check (period_number between 1 and 12),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  closed_by uuid references auth.users(id) on delete restrict,
  reopened_at timestamptz,
  reopened_by uuid references auth.users(id) on delete restrict,
  reopen_reason text,
  created_at timestamptz not null default now(),
  unique (fiscal_year_id, period_number),
  unique (id, accounting_entity_id),
  constraint accounting_periods_year_fk
    foreign key (fiscal_year_id, accounting_entity_id)
    references public.accounting_fiscal_years(id, accounting_entity_id)
    on delete cascade,
  check (ends_on >= starts_on)
);

create table public.accounting_tax_codes (
  id uuid primary key default gen_random_uuid(),
  accounting_entity_id uuid not null references public.accounting_entities(id) on delete cascade,
  code text not null check (char_length(trim(code)) between 1 and 30),
  name text not null check (char_length(trim(name)) between 2 and 100),
  direction text not null check (direction in ('input', 'output', 'none')),
  rate_basis_points integer not null check (rate_basis_points between 0 and 10000),
  active boolean not null default true,
  normative boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (accounting_entity_id, code),
  unique (id, accounting_entity_id)
);

create trigger accounting_entities_set_updated_at
before update on public.accounting_entities
for each row execute function public.set_updated_at();
create trigger accounting_members_set_updated_at
before update on public.accounting_members
for each row execute function public.set_updated_at();
create trigger accounting_accounts_set_updated_at
before update on public.accounting_accounts
for each row execute function public.set_updated_at();

create index accounting_entity_farms_farm_idx on public.accounting_entity_farms (farm_id);
create index accounting_entity_farms_created_by_idx on public.accounting_entity_farms (created_by);
create index accounting_members_user_idx on public.accounting_members (user_id);
create index accounting_members_created_by_idx on public.accounting_members (created_by);
create index accounting_chart_versions_created_by_idx on public.accounting_chart_versions (created_by);
create index accounting_accounts_chart_idx on public.accounting_accounts (chart_version_id);
create index accounting_accounts_parent_idx on public.accounting_accounts (parent_account_id);
create index accounting_accounts_created_by_idx on public.accounting_accounts (created_by);
create index accounting_policies_confirmed_by_idx on public.accounting_policies (confirmed_by);
create index accounting_fiscal_years_closed_by_idx on public.accounting_fiscal_years (closed_by);
create index accounting_fiscal_years_created_by_idx on public.accounting_fiscal_years (created_by);
create index accounting_periods_entity_dates_idx on public.accounting_periods (accounting_entity_id, starts_on, ends_on);
create index accounting_periods_closed_by_idx on public.accounting_periods (closed_by);
create index accounting_periods_reopened_by_idx on public.accounting_periods (reopened_by);
create index accounting_tax_codes_created_by_idx on public.accounting_tax_codes (created_by);

create or replace function private.is_accounting_member(
  target_entity_id uuid,
  allowed_roles text[] default array['holder', 'accountant', 'contributor', 'viewer']
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.accounting_members
    where accounting_entity_id = target_entity_id
      and user_id = (select auth.uid())
      and role = any(allowed_roles)
  );
$$;

revoke all on function private.is_accounting_member(uuid, text[]) from public;
grant execute on function private.is_accounting_member(uuid, text[]) to authenticated, service_role;

alter table public.accounting_entities enable row level security;
alter table public.accounting_entity_farms enable row level security;
alter table public.accounting_members enable row level security;
alter table public.accounting_chart_versions enable row level security;
alter table public.accounting_accounts enable row level security;
alter table public.accounting_policies enable row level security;
alter table public.accounting_fiscal_years enable row level security;
alter table public.accounting_periods enable row level security;
alter table public.accounting_tax_codes enable row level security;

create policy "Accounting members view entities" on public.accounting_entities
for select to authenticated using (private.is_accounting_member(id));
create policy "Accounting holders update entities" on public.accounting_entities
for update to authenticated
using (private.is_accounting_member(id, array['holder']))
with check (private.is_accounting_member(id, array['holder']));

create policy "Accounting members view entity farms" on public.accounting_entity_farms
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting holders manage entity farms" on public.accounting_entity_farms
for all to authenticated
using (private.is_accounting_member(accounting_entity_id, array['holder']))
with check (private.is_accounting_member(accounting_entity_id, array['holder']));

create policy "Accounting members view memberships" on public.accounting_members
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting holders manage memberships" on public.accounting_members
for all to authenticated
using (private.is_accounting_member(accounting_entity_id, array['holder']))
with check (private.is_accounting_member(accounting_entity_id, array['holder']));

create policy "Accounting members view chart versions" on public.accounting_chart_versions
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting holders manage chart versions" on public.accounting_chart_versions
for all to authenticated
using (private.is_accounting_member(accounting_entity_id, array['holder']))
with check (private.is_accounting_member(accounting_entity_id, array['holder']));

create policy "Accounting members view accounts" on public.accounting_accounts
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals create custom accounts" on public.accounting_accounts
for insert to authenticated with check (
  not normative
  and private.is_accounting_member(accounting_entity_id, array['holder', 'accountant'])
);
create policy "Accounting professionals update custom accounts" on public.accounting_accounts
for update to authenticated
using (
  not normative
  and private.is_accounting_member(accounting_entity_id, array['holder', 'accountant'])
)
with check (
  not normative
  and private.is_accounting_member(accounting_entity_id, array['holder', 'accountant'])
);

create policy "Accounting members view policies" on public.accounting_policies
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals create policies" on public.accounting_policies
for insert to authenticated with check (
  private.is_accounting_member(accounting_entity_id, array['holder', 'accountant'])
  and confirmed_by = (select auth.uid())
);

create policy "Accounting members view fiscal years" on public.accounting_fiscal_years
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage fiscal years" on public.accounting_fiscal_years
for all to authenticated
using (private.is_accounting_member(accounting_entity_id, array['holder', 'accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder', 'accountant']));

create policy "Accounting members view periods" on public.accounting_periods
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals manage periods" on public.accounting_periods
for all to authenticated
using (private.is_accounting_member(accounting_entity_id, array['holder', 'accountant']))
with check (private.is_accounting_member(accounting_entity_id, array['holder', 'accountant']));

create policy "Accounting members view tax codes" on public.accounting_tax_codes
for select to authenticated using (private.is_accounting_member(accounting_entity_id));
create policy "Accounting professionals create custom tax codes" on public.accounting_tax_codes
for insert to authenticated with check (
  not normative
  and private.is_accounting_member(accounting_entity_id, array['holder', 'accountant'])
);

grant select, update on public.accounting_entities to authenticated;
grant select, insert, update, delete on public.accounting_entity_farms to authenticated;
grant select, insert, update, delete on public.accounting_members to authenticated;
grant select, insert, update, delete on public.accounting_chart_versions to authenticated;
grant select, insert, update on public.accounting_accounts to authenticated;
grant select, insert on public.accounting_policies to authenticated;
grant select, insert, update, delete on public.accounting_fiscal_years to authenticated;
grant select, insert, update, delete on public.accounting_periods to authenticated;
grant select, insert on public.accounting_tax_codes to authenticated;

create or replace function private.seed_accounting_year(
  target_entity_id uuid,
  target_year integer,
  actor_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_year_id uuid;
  month_number integer;
begin
  insert into public.accounting_fiscal_years (
    accounting_entity_id, fiscal_year, starts_on, ends_on, created_by
  ) values (
    target_entity_id, target_year, make_date(target_year, 1, 1),
    make_date(target_year, 12, 31), actor_user_id
  ) returning id into new_year_id;

  for month_number in 1..12 loop
    insert into public.accounting_periods (
      accounting_entity_id, fiscal_year_id, period_number, starts_on, ends_on
    ) values (
      target_entity_id, new_year_id, month_number,
      make_date(target_year, month_number, 1),
      (make_date(target_year, month_number, 1) + interval '1 month - 1 day')::date
    );
  end loop;
  return new_year_id;
end;
$$;

create or replace function private.create_accounting_entity(
  legal_name text,
  tax_identifier text,
  farm_id uuid,
  fiscal_year integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_user_id uuid := auth.uid();
  new_entity_id uuid;
  new_chart_id uuid;
begin
  if actor_user_id is null then raise exception 'accounting_unauthorized'; end if;
  if not public.is_farm_admin(farm_id) then raise exception 'accounting_farm_forbidden'; end if;
  if fiscal_year < 2000 or fiscal_year > 2200 then raise exception 'accounting_year_invalid'; end if;

  insert into public.accounting_entities (legal_name, tax_identifier, created_by)
  values (trim(legal_name), nullif(trim(tax_identifier), ''), actor_user_id)
  returning id into new_entity_id;

  insert into public.accounting_members (accounting_entity_id, user_id, role, created_by)
  values (new_entity_id, actor_user_id, 'holder', actor_user_id);
  insert into public.accounting_entity_farms (accounting_entity_id, farm_id, created_by)
  values (new_entity_id, farm_id, actor_user_id);
  insert into public.accounting_chart_versions (
    accounting_entity_id, framework, version, effective_from,
    normative_reference, created_by
  ) values (
    new_entity_id, 'PGC_PYMES', '2007-vigente-2026',
    make_date(fiscal_year, 1, 1),
    'Real Decreto 1515/2007 y modificaciones vigentes', actor_user_id
  ) returning id into new_chart_id;

  insert into public.accounting_accounts (
    accounting_entity_id, chart_version_id, code, name, account_type,
    normal_balance, normative, created_by
  )
  select new_entity_id, new_chart_id, account.code, account.name,
    account.account_type, account.normal_balance, true, actor_user_id
  from (values
    ('100','Capital social o fondo patrimonial','equity','credit'),
    ('113','Reservas voluntarias','equity','credit'),
    ('129','Resultado del ejercicio','equity','credit'),
    ('170','Deudas a largo plazo con entidades de crédito','liability','credit'),
    ('210','Terrenos y bienes naturales','asset','debit'),
    ('211','Construcciones','asset','debit'),
    ('213','Maquinaria','asset','debit'),
    ('218','Elementos de transporte','asset','debit'),
    ('281','Amortización acumulada del inmovilizado material','asset','credit'),
    ('300','Ganado destinado a venta o engorde','asset','debit'),
    ('301','Piensos y forrajes','asset','debit'),
    ('400','Proveedores','liability','credit'),
    ('410','Acreedores por prestaciones de servicios','liability','credit'),
    ('430','Clientes','asset','debit'),
    ('472','Hacienda Pública, IVA soportado','asset','debit'),
    ('475','Hacienda Pública, acreedora','liability','credit'),
    ('477','Hacienda Pública, IVA repercutido','liability','credit'),
    ('520','Deudas a corto plazo con entidades de crédito','liability','credit'),
    ('570','Caja','asset','debit'),
    ('572','Bancos e instituciones de crédito','asset','debit'),
    ('600','Compras de mercaderías y ganado','expense','debit'),
    ('602','Compras de otros aprovisionamientos','expense','debit'),
    ('621','Arrendamientos y cánones','expense','debit'),
    ('622','Reparaciones y conservación','expense','debit'),
    ('628','Suministros','expense','debit'),
    ('640','Sueldos y salarios','expense','debit'),
    ('642','Seguridad Social a cargo de la empresa','expense','debit'),
    ('681','Amortización del inmovilizado material','expense','debit'),
    ('700','Ventas de ganado y productos','income','credit'),
    ('705','Prestaciones de servicios','income','credit'),
    ('740','Subvenciones a la explotación','income','credit')
  ) as account(code, name, account_type, normal_balance);

  insert into public.accounting_tax_codes (
    accounting_entity_id, code, name, direction, rate_basis_points,
    normative, created_by
  ) values
    (new_entity_id, 'IVA_IN_0', 'IVA soportado 0 %', 'input', 0, true, actor_user_id),
    (new_entity_id, 'IVA_IN_4', 'IVA soportado 4 %', 'input', 400, true, actor_user_id),
    (new_entity_id, 'IVA_IN_10', 'IVA soportado 10 %', 'input', 1000, true, actor_user_id),
    (new_entity_id, 'IVA_IN_21', 'IVA soportado 21 %', 'input', 2100, true, actor_user_id),
    (new_entity_id, 'IVA_OUT_0', 'IVA repercutido 0 %', 'output', 0, true, actor_user_id),
    (new_entity_id, 'IVA_OUT_4', 'IVA repercutido 4 %', 'output', 400, true, actor_user_id),
    (new_entity_id, 'IVA_OUT_10', 'IVA repercutido 10 %', 'output', 1000, true, actor_user_id),
    (new_entity_id, 'IVA_OUT_21', 'IVA repercutido 21 %', 'output', 2100, true, actor_user_id);

  perform private.seed_accounting_year(new_entity_id, fiscal_year, actor_user_id);
  return new_entity_id;
end;
$$;

create or replace function public.create_accounting_entity(
  legal_name text,
  tax_identifier text,
  farm_id uuid,
  fiscal_year integer
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.create_accounting_entity(legal_name, tax_identifier, farm_id, fiscal_year);
$$;

create or replace function public.create_accounting_fiscal_year(
  accounting_entity_id uuid,
  fiscal_year integer
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not private.is_accounting_member(accounting_entity_id, array['holder', 'accountant']) then
    raise exception 'accounting_year_forbidden';
  end if;
  return private.seed_accounting_year(accounting_entity_id, fiscal_year, auth.uid());
end;
$$;

revoke all on function private.seed_accounting_year(uuid, integer, uuid) from public;
revoke all on function private.create_accounting_entity(text, text, uuid, integer) from public;
revoke all on function public.create_accounting_entity(text, text, uuid, integer) from public;
revoke all on function public.create_accounting_fiscal_year(uuid, integer) from public;
grant execute on function private.seed_accounting_year(uuid, integer, uuid) to authenticated, service_role;
grant execute on function private.create_accounting_entity(text, text, uuid, integer) to authenticated, service_role;
grant execute on function public.create_accounting_entity(text, text, uuid, integer) to authenticated;
grant execute on function public.create_accounting_fiscal_year(uuid, integer) to authenticated;

revoke all on public.accounting_entities from anon;
revoke all on public.accounting_entity_farms from anon;
revoke all on public.accounting_members from anon;
revoke all on public.accounting_chart_versions from anon;
revoke all on public.accounting_accounts from anon;
revoke all on public.accounting_policies from anon;
revoke all on public.accounting_fiscal_years from anon;
revoke all on public.accounting_periods from anon;
revoke all on public.accounting_tax_codes from anon;

grant all on public.accounting_entities to service_role;
grant all on public.accounting_entity_farms to service_role;
grant all on public.accounting_members to service_role;
grant all on public.accounting_chart_versions to service_role;
grant all on public.accounting_accounts to service_role;
grant all on public.accounting_policies to service_role;
grant all on public.accounting_fiscal_years to service_role;
grant all on public.accounting_periods to service_role;
grant all on public.accounting_tax_codes to service_role;
