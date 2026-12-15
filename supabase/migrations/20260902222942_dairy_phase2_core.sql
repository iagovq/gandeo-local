-- Dairy phase 2: farm-scoped operational milk records.

alter table public.contacts
  add constraint contacts_id_farm_id_key unique (id, farm_id);

alter table public.treatments
  add column withdrawal_end_date_meat date null,
  add column withdrawal_end_date_milk date null;

update public.treatments
set withdrawal_end_date_meat = withdrawal_end_date
where withdrawal_end_date is not null;

alter table public.documents
  drop constraint documents_document_type_check;

alter table public.documents
  add constraint documents_document_type_check check (document_type in (
    'unknown', 'invoice_purchase', 'invoice_sale', 'delivery_note',
    'health_document', 'prescription', 'guide', 'dib', 'other',
    'generated_invoice', 'generated_monthly_report',
    'milk_delivery_receipt', 'milk_quality_report', 'milk_settlement',
    'milk_contract', 'milk_production_report', 'dairy_processing_sheet'
  ));

create table public.dairy_tanks (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  identifier text null,
  capacity_liters numeric(12,3) not null,
  status text not null default 'active',
  target_temperature_c numeric(5,2) null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dairy_tanks_id_farm_key unique (id, farm_id),
  constraint dairy_tanks_name_check check (length(trim(name)) > 0),
  constraint dairy_tanks_capacity_check check (capacity_liters > 0),
  constraint dairy_tanks_status_check check (status in ('active', 'archived')),
  constraint dairy_tanks_temperature_check check (target_temperature_c is null or target_temperature_c between -10 and 30),
  constraint dairy_tanks_farm_name_key unique (farm_id, name)
);

create table public.dairy_lactations (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  birth_id uuid null,
  lactation_number integer not null,
  start_date date not null,
  dry_date date null,
  closed_date date null,
  status text not null default 'active',
  close_reason text null,
  notes text null,
  source text not null default 'manual',
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dairy_lactations_id_farm_key unique (id, farm_id),
  constraint dairy_lactations_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete restrict,
  constraint dairy_lactations_birth_farm_fk foreign key (birth_id, farm_id)
    references public.births(id, farm_id) on delete set null,
  constraint dairy_lactations_number_check check (lactation_number > 0),
  constraint dairy_lactations_status_check check (status in ('active', 'dry', 'closed', 'cancelled')),
  constraint dairy_lactations_source_check check (source in ('manual', 'csv', 'document', 'birth_draft')),
  constraint dairy_lactations_dates_check check (
    dry_date is null or dry_date >= start_date
  ),
  constraint dairy_lactations_close_date_check check (
    closed_date is null or closed_date >= start_date
  ),
  constraint dairy_lactations_farm_animal_number_key unique (farm_id, animal_id, lactation_number)
);

create unique index dairy_lactations_one_open_per_animal_idx
  on public.dairy_lactations(farm_id, animal_id)
  where (status in ('active', 'dry'));

create table public.milk_production_records (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  record_date date not null,
  shift text not null default 'daily',
  liters numeric(14,3) not null check (liters > 0),
  scope text not null,
  tank_id uuid null,
  animal_id uuid null,
  lactation_id uuid null,
  source text not null default 'manual',
  status text not null default 'draft',
  document_id uuid null,
  extraction_id uuid null,
  source_coordinate jsonb null,
  source_fingerprint text null,
  action_id uuid null,
  supersedes_record_id uuid null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  confirmed_by uuid null references auth.users(id) on delete restrict,
  confirmed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint milk_production_records_id_farm_key unique (id, farm_id),
  constraint milk_production_records_tank_farm_fk foreign key (tank_id, farm_id)
    references public.dairy_tanks(id, farm_id) on delete restrict,
  constraint milk_production_records_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete restrict,
  constraint milk_production_records_lactation_farm_fk foreign key (lactation_id, farm_id)
    references public.dairy_lactations(id, farm_id) on delete restrict,
  constraint milk_production_records_document_farm_fk foreign key (document_id, farm_id)
    references public.documents(id, farm_id) on delete set null,
  constraint milk_production_records_extraction_farm_fk foreign key (extraction_id, farm_id)
    references public.document_extractions(id, farm_id) on delete set null,
  constraint milk_production_records_supersedes_farm_fk foreign key (supersedes_record_id, farm_id)
    references public.milk_production_records(id, farm_id) on delete restrict,
  constraint milk_production_records_shift_check check (shift in ('morning', 'afternoon', 'night', 'daily', 'robotic', 'other')),
  constraint milk_production_records_source_check check (source in ('manual', 'csv', 'document', 'api_future')),
  constraint milk_production_records_status_check check (status in ('draft', 'confirmed', 'cancelled')),
  constraint milk_production_records_scope_check check (
    (scope = 'farm' and tank_id is null and animal_id is null and lactation_id is null)
    or (scope = 'tank' and tank_id is not null and animal_id is null and lactation_id is null)
    or (scope = 'animal' and tank_id is null and animal_id is not null and lactation_id is not null)
  )
);

create unique index milk_production_records_source_fingerprint_idx
  on public.milk_production_records(farm_id, source_fingerprint)
  where source_fingerprint is not null;

create table public.milk_deliveries (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  collected_at timestamptz not null,
  liters numeric(14,3) not null check (liters > 0),
  buyer_contact_id uuid null,
  operator_name text null,
  tanker_identifier text null,
  receipt_number text null,
  temperature_c numeric(5,2) null,
  visual_inspection text null,
  cleaning_record text null,
  sample_taken boolean null,
  sampler_reference text null,
  onsite_inhibitors_status text not null default 'not_tested',
  status text not null default 'planned',
  rejection_reason text null,
  document_id uuid null,
  source_fingerprint text null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint milk_deliveries_id_farm_key unique (id, farm_id),
  constraint milk_deliveries_buyer_farm_fk foreign key (buyer_contact_id, farm_id)
    references public.contacts(id, farm_id) on delete restrict,
  constraint milk_deliveries_document_farm_fk foreign key (document_id, farm_id)
    references public.documents(id, farm_id) on delete set null,
  constraint milk_deliveries_inhibitors_check check (onsite_inhibitors_status in ('negative', 'positive', 'inconclusive', 'not_tested')),
  constraint milk_deliveries_status_check check (status in ('planned', 'collected', 'rejected', 'cancelled')),
  constraint milk_deliveries_rejection_check check (status <> 'rejected' or length(trim(rejection_reason)) > 0)
);

create unique index milk_deliveries_source_fingerprint_idx
  on public.milk_deliveries(farm_id, source_fingerprint)
  where source_fingerprint is not null;

create table public.milk_delivery_tanks (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  delivery_id uuid not null,
  tank_id uuid not null,
  liters numeric(14,3) null check (liters is null or liters > 0),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint milk_delivery_tanks_id_farm_key unique (id, farm_id),
  constraint milk_delivery_tanks_delivery_farm_fk foreign key (delivery_id, farm_id)
    references public.milk_deliveries(id, farm_id) on delete cascade,
  constraint milk_delivery_tanks_tank_farm_fk foreign key (tank_id, farm_id)
    references public.dairy_tanks(id, farm_id) on delete restrict,
  constraint milk_delivery_tanks_unique unique (delivery_id, tank_id)
);

create table public.milk_samples (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  context text not null,
  sampled_at timestamptz not null,
  sample_code text null,
  laboratory text null,
  animal_id uuid null,
  tank_id uuid null,
  delivery_id uuid null,
  document_id uuid null,
  extraction_id uuid null,
  fat_percent numeric(7,4) null,
  protein_percent numeric(7,4) null,
  lactose_percent numeric(7,4) null,
  solids_non_fat_percent numeric(7,4) null,
  casein_percent numeric(7,4) null,
  urea_mg_dl numeric(12,4) null,
  ph numeric(6,3) null,
  bhb_mmol_l numeric(12,4) null,
  somatic_cells_per_ml bigint null,
  bacteria_cfu_per_ml bigint null,
  freezing_point_c numeric(8,5) null,
  inhibitors_status text not null default 'not_tested',
  other_results jsonb not null default '[]'::jsonb,
  status text not null default 'draft',
  warnings jsonb not null default '[]'::jsonb,
  source_fingerprint text null,
  supersedes_sample_id uuid null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  confirmed_by uuid null references auth.users(id) on delete restrict,
  confirmed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint milk_samples_id_farm_key unique (id, farm_id),
  constraint milk_samples_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete restrict,
  constraint milk_samples_tank_farm_fk foreign key (tank_id, farm_id)
    references public.dairy_tanks(id, farm_id) on delete restrict,
  constraint milk_samples_delivery_farm_fk foreign key (delivery_id, farm_id)
    references public.milk_deliveries(id, farm_id) on delete restrict,
  constraint milk_samples_document_farm_fk foreign key (document_id, farm_id)
    references public.documents(id, farm_id) on delete set null,
  constraint milk_samples_extraction_farm_fk foreign key (extraction_id, farm_id)
    references public.document_extractions(id, farm_id) on delete set null,
  constraint milk_samples_supersedes_farm_fk foreign key (supersedes_sample_id, farm_id)
    references public.milk_samples(id, farm_id) on delete restrict,
  constraint milk_samples_context_check check (context in ('quality_payment', 'milk_recording', 'farm_control', 'delivery', 'tank', 'animal')),
  constraint milk_samples_context_origin_check check (
    (context <> 'tank' or tank_id is not null)
    and (context <> 'animal' or animal_id is not null)
    and (context <> 'delivery' or delivery_id is not null)
  ),
  constraint milk_samples_inhibitors_status_check check (inhibitors_status in ('negative', 'positive', 'inconclusive', 'not_tested')),
  constraint milk_samples_status_check check (status in ('draft', 'confirmed', 'cancelled')),
  constraint milk_samples_percentages_check check (
    (fat_percent is null or fat_percent between 0 and 100)
    and (protein_percent is null or protein_percent between 0 and 100)
    and (lactose_percent is null or lactose_percent between 0 and 100)
    and (solids_non_fat_percent is null or solids_non_fat_percent between 0 and 100)
    and (casein_percent is null or casein_percent between 0 and 100)
  ),
  constraint milk_samples_counts_check check (
    (somatic_cells_per_ml is null or somatic_cells_per_ml >= 0)
    and (bacteria_cfu_per_ml is null or bacteria_cfu_per_ml >= 0)
  ),
  constraint milk_samples_other_results_check check (jsonb_typeof(other_results) = 'array'),
  constraint milk_samples_warnings_check check (jsonb_typeof(warnings) = 'array')
);

create unique index milk_samples_source_fingerprint_idx
  on public.milk_samples(farm_id, source_fingerprint)
  where source_fingerprint is not null;

create table public.milk_settlements (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  buyer_contact_id uuid null,
  period_start date not null,
  period_end date not null,
  settled_liters numeric(14,3) not null check (settled_liters > 0),
  base_amount numeric(14,2) not null check (base_amount >= 0),
  tax_amount numeric(14,2) not null default 0 check (tax_amount >= 0),
  withholding_amount numeric(14,2) not null default 0 check (withholding_amount >= 0),
  total_amount numeric(14,2) not null check (total_amount > 0),
  effective_price_per_liter numeric(14,6) generated always as (total_amount / settled_liters) stored,
  currency text not null default 'EUR',
  document_id uuid null,
  transaction_id uuid null,
  status text not null default 'draft',
  source_fingerprint text null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  confirmed_by uuid null references auth.users(id) on delete restrict,
  confirmed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint milk_settlements_id_farm_key unique (id, farm_id),
  constraint milk_settlements_buyer_farm_fk foreign key (buyer_contact_id, farm_id)
    references public.contacts(id, farm_id) on delete restrict,
  constraint milk_settlements_document_farm_fk foreign key (document_id, farm_id)
    references public.documents(id, farm_id) on delete set null,
  constraint milk_settlements_transaction_farm_fk foreign key (transaction_id, farm_id)
    references public.transactions(id, farm_id) on delete restrict,
  constraint milk_settlements_dates_check check (period_end >= period_start),
  constraint milk_settlements_status_check check (status in ('draft', 'confirmed', 'cancelled')),
  constraint milk_settlements_currency_check check (currency ~ '^[A-Z]{3}$')
);

create unique index milk_settlements_transaction_unique_idx
  on public.milk_settlements(transaction_id)
  where transaction_id is not null;

create unique index milk_settlements_source_fingerprint_idx
  on public.milk_settlements(farm_id, source_fingerprint)
  where source_fingerprint is not null;

create table public.milk_settlement_lines (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  settlement_id uuid not null,
  line_type text not null,
  description text not null,
  quantity numeric(14,4) null,
  rate numeric(14,6) null,
  amount numeric(14,2) not null,
  unit text null,
  sort_order integer not null default 0,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint milk_settlement_lines_id_farm_key unique (id, farm_id),
  constraint milk_settlement_lines_settlement_farm_fk foreign key (settlement_id, farm_id)
    references public.milk_settlements(id, farm_id) on delete cascade,
  constraint milk_settlement_lines_type_check check (line_type in ('base', 'fat_bonus', 'protein_bonus', 'quality_bonus', 'volume_bonus', 'penalty', 'transport', 'tax', 'other')),
  constraint milk_settlement_lines_description_check check (length(trim(description)) > 0)
);

create table public.milk_contracts (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  buyer_contact_id uuid null,
  species text not null default 'bovine',
  status text not null default 'active',
  stable_relationship boolean null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint milk_contracts_id_farm_key unique (id, farm_id),
  constraint milk_contracts_buyer_farm_fk foreign key (buyer_contact_id, farm_id)
    references public.contacts(id, farm_id) on delete restrict,
  constraint milk_contracts_species_check check (species in ('bovine')),
  constraint milk_contracts_status_check check (status in ('draft', 'active', 'expired', 'terminated', 'cancelled'))
);

create table public.milk_contract_versions (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  contract_id uuid not null,
  version_number integer not null,
  previous_version_id uuid null,
  valid_from date not null,
  valid_to date null,
  contracted_liters numeric(14,3) null,
  volume_tolerance_percent numeric(7,4) null,
  quality_differentiation text null,
  price_type text not null,
  price_formula text null,
  bonuses_penalties text null,
  signed_document_id uuid null,
  status text not null default 'draft',
  confirmed_by uuid null references auth.users(id) on delete restrict,
  confirmed_at timestamptz null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint milk_contract_versions_id_farm_key unique (id, farm_id),
  constraint milk_contract_versions_contract_farm_fk foreign key (contract_id, farm_id)
    references public.milk_contracts(id, farm_id) on delete cascade,
  constraint milk_contract_versions_previous_farm_fk foreign key (previous_version_id, farm_id)
    references public.milk_contract_versions(id, farm_id) on delete restrict,
  constraint milk_contract_versions_document_farm_fk foreign key (signed_document_id, farm_id)
    references public.documents(id, farm_id) on delete set null,
  constraint milk_contract_versions_number_check check (version_number > 0),
  constraint milk_contract_versions_dates_check check (valid_to is null or valid_to >= valid_from),
  constraint milk_contract_versions_volume_check check (contracted_liters is null or contracted_liters > 0),
  constraint milk_contract_versions_tolerance_check check (volume_tolerance_percent is null or volume_tolerance_percent between 0 and 100),
  constraint milk_contract_versions_price_type_check check (price_type in ('fixed', 'variable', 'mixed')),
  constraint milk_contract_versions_status_check check (status in ('draft', 'confirmed', 'cancelled')),
  constraint milk_contract_versions_contract_number_key unique (contract_id, version_number)
);

create table public.milk_exclusion_periods (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  starts_at timestamptz not null,
  expected_ends_at timestamptz null,
  actual_ends_at timestamptz null,
  origin text not null,
  treatment_id uuid null,
  udder_health_event_id uuid null,
  reason text not null,
  destination text not null default 'separated',
  status text not null default 'active',
  exception_confirmed boolean not null default false,
  exception_reason text null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint milk_exclusion_periods_id_farm_key unique (id, farm_id),
  constraint milk_exclusion_periods_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete restrict,
  constraint milk_exclusion_periods_treatment_farm_fk foreign key (treatment_id, farm_id)
    references public.treatments(id, farm_id) on delete restrict,
  constraint milk_exclusion_periods_origin_check check (origin in ('treatment', 'udder_health', 'manual', 'other')),
  constraint milk_exclusion_periods_destination_check check (destination in ('discarded', 'separated', 'other')),
  constraint milk_exclusion_periods_status_check check (status in ('active', 'completed', 'cancelled')),
  constraint milk_exclusion_periods_dates_check check (
    (expected_ends_at is null or expected_ends_at >= starts_at)
    and (actual_ends_at is null or actual_ends_at >= starts_at)
  ),
  constraint milk_exclusion_periods_exception_check check (
    not exception_confirmed or length(trim(exception_reason)) > 0
  )
);

create index dairy_tanks_farm_status_idx on public.dairy_tanks(farm_id, status, name);
create index dairy_lactations_farm_status_idx on public.dairy_lactations(farm_id, status, start_date desc);
create index dairy_lactations_animal_date_idx on public.dairy_lactations(farm_id, animal_id, start_date desc);
create index milk_production_records_farm_date_idx on public.milk_production_records(farm_id, record_date desc, shift);
create index milk_production_records_animal_date_idx on public.milk_production_records(farm_id, animal_id, record_date desc) where animal_id is not null;
create index milk_samples_farm_date_idx on public.milk_samples(farm_id, sampled_at desc);
create index milk_samples_animal_date_idx on public.milk_samples(farm_id, animal_id, sampled_at desc) where animal_id is not null;
create index milk_deliveries_farm_date_idx on public.milk_deliveries(farm_id, collected_at desc);
create index milk_settlements_farm_period_idx on public.milk_settlements(farm_id, period_end desc, period_start desc);
create index milk_contracts_farm_status_idx on public.milk_contracts(farm_id, status, updated_at desc);
create index milk_contract_versions_contract_date_idx on public.milk_contract_versions(farm_id, contract_id, valid_from desc);
create index milk_exclusion_periods_active_idx on public.milk_exclusion_periods(farm_id, starts_at, expected_ends_at) where status = 'active';

create trigger dairy_tanks_set_updated_at before update on public.dairy_tanks
for each row execute function public.set_updated_at();
create trigger dairy_lactations_set_updated_at before update on public.dairy_lactations
for each row execute function public.set_updated_at();
create trigger milk_production_records_set_updated_at before update on public.milk_production_records
for each row execute function public.set_updated_at();
create trigger milk_samples_set_updated_at before update on public.milk_samples
for each row execute function public.set_updated_at();
create trigger milk_deliveries_set_updated_at before update on public.milk_deliveries
for each row execute function public.set_updated_at();
create trigger milk_settlements_set_updated_at before update on public.milk_settlements
for each row execute function public.set_updated_at();
create trigger milk_contracts_set_updated_at before update on public.milk_contracts
for each row execute function public.set_updated_at();
create trigger milk_contract_versions_set_updated_at before update on public.milk_contract_versions
for each row execute function public.set_updated_at();
create trigger milk_exclusion_periods_set_updated_at before update on public.milk_exclusion_periods
for each row execute function public.set_updated_at();

create function public.ensure_dairy_farm_record()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.farms
    where id = new.farm_id and farm_type = 'dairy_cattle'
  ) then
    raise exception 'dairy_farm_required';
  end if;
  return new;
end;
$$;

revoke execute on function public.ensure_dairy_farm_record() from public;

create trigger dairy_tanks_require_dairy_farm before insert or update on public.dairy_tanks for each row execute function public.ensure_dairy_farm_record();
create trigger dairy_lactations_require_dairy_farm before insert or update on public.dairy_lactations for each row execute function public.ensure_dairy_farm_record();
create trigger milk_production_require_dairy_farm before insert or update on public.milk_production_records for each row execute function public.ensure_dairy_farm_record();
create trigger milk_samples_require_dairy_farm before insert or update on public.milk_samples for each row execute function public.ensure_dairy_farm_record();
create trigger milk_deliveries_require_dairy_farm before insert or update on public.milk_deliveries for each row execute function public.ensure_dairy_farm_record();
create trigger milk_delivery_tanks_require_dairy_farm before insert or update on public.milk_delivery_tanks for each row execute function public.ensure_dairy_farm_record();
create trigger milk_settlements_require_dairy_farm before insert or update on public.milk_settlements for each row execute function public.ensure_dairy_farm_record();
create trigger milk_settlement_lines_require_dairy_farm before insert or update on public.milk_settlement_lines for each row execute function public.ensure_dairy_farm_record();
create trigger milk_contracts_require_dairy_farm before insert or update on public.milk_contracts for each row execute function public.ensure_dairy_farm_record();
create trigger milk_contract_versions_require_dairy_farm before insert or update on public.milk_contract_versions for each row execute function public.ensure_dairy_farm_record();
create trigger milk_exclusions_require_dairy_farm before insert or update on public.milk_exclusion_periods for each row execute function public.ensure_dairy_farm_record();

create function public.validate_dairy_lactation_record()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.start_date > current_date then
    raise exception 'dairy_lactation_future_start';
  end if;
  if not exists (
    select 1 from public.animals
    where id = new.animal_id and farm_id = new.farm_id and sex = 'female'
  ) then
    raise exception 'dairy_lactation_female_required';
  end if;
  return new;
end;
$$;

revoke execute on function public.validate_dairy_lactation_record() from public;
create trigger dairy_lactations_validate before insert or update on public.dairy_lactations
for each row execute function public.validate_dairy_lactation_record();

create function public.validate_individual_milk_record()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  lactation_row public.dairy_lactations%rowtype;
begin
  if new.scope <> 'animal' then
    return new;
  end if;
  select * into lactation_row from public.dairy_lactations
  where id = new.lactation_id and farm_id = new.farm_id and animal_id = new.animal_id;
  if lactation_row.id is null then
    raise exception 'milk_record_lactation_required';
  end if;
  if new.record_date < lactation_row.start_date
    or (lactation_row.closed_date is not null and new.record_date > lactation_row.closed_date) then
    raise exception 'milk_record_outside_lactation';
  end if;
  return new;
end;
$$;

revoke execute on function public.validate_individual_milk_record() from public;
create trigger milk_production_validate_individual before insert or update on public.milk_production_records
for each row execute function public.validate_individual_milk_record();

create function public.prevent_confirmed_dairy_record_rewrite()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if old.status = 'confirmed'
    and (to_jsonb(new) - 'status' - 'updated_at' - 'updated_by' - 'transaction_id')
      <> (to_jsonb(old) - 'status' - 'updated_at' - 'updated_by' - 'transaction_id') then
    raise exception 'confirmed_dairy_record_immutable';
  end if;
  return new;
end;
$$;

revoke execute on function public.prevent_confirmed_dairy_record_rewrite() from public;
create trigger milk_production_confirmed_immutable before update on public.milk_production_records for each row execute function public.prevent_confirmed_dairy_record_rewrite();
create trigger milk_samples_confirmed_immutable before update on public.milk_samples for each row execute function public.prevent_confirmed_dairy_record_rewrite();
create trigger milk_settlements_confirmed_immutable before update on public.milk_settlements for each row execute function public.prevent_confirmed_dairy_record_rewrite();
create trigger milk_contract_versions_confirmed_immutable before update on public.milk_contract_versions for each row execute function public.prevent_confirmed_dairy_record_rewrite();

alter table public.dairy_tanks enable row level security;
alter table public.dairy_lactations enable row level security;
alter table public.milk_production_records enable row level security;
alter table public.milk_samples enable row level security;
alter table public.milk_deliveries enable row level security;
alter table public.milk_delivery_tanks enable row level security;
alter table public.milk_settlements enable row level security;
alter table public.milk_settlement_lines enable row level security;
alter table public.milk_contracts enable row level security;
alter table public.milk_contract_versions enable row level security;
alter table public.milk_exclusion_periods enable row level security;

revoke all on public.dairy_tanks, public.dairy_lactations, public.milk_production_records,
  public.milk_samples, public.milk_deliveries, public.milk_delivery_tanks,
  public.milk_settlements, public.milk_settlement_lines, public.milk_contracts,
  public.milk_contract_versions, public.milk_exclusion_periods from anon, authenticated, service_role;

grant select, insert, update on public.dairy_tanks, public.dairy_lactations,
  public.milk_production_records, public.milk_samples,
  public.milk_exclusion_periods to authenticated;

-- Commercial aggregates are written only through the transactional RPCs below.
-- Members can read them, but cannot bypass tank links, line reconciliation,
-- versioning or audited lifecycle transitions through the Data API.
grant select on public.milk_deliveries, public.milk_delivery_tanks,
  public.milk_settlements, public.milk_settlement_lines, public.milk_contracts,
  public.milk_contract_versions to authenticated;

grant select, insert, update, delete on public.dairy_tanks, public.dairy_lactations, public.milk_production_records,
  public.milk_samples, public.milk_deliveries, public.milk_delivery_tanks,
  public.milk_settlements, public.milk_settlement_lines, public.milk_contracts,
  public.milk_contract_versions, public.milk_exclusion_periods to service_role;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'dairy_tanks', 'dairy_lactations', 'milk_production_records', 'milk_samples',
    'milk_deliveries', 'milk_delivery_tanks', 'milk_settlements',
    'milk_settlement_lines', 'milk_contracts', 'milk_contract_versions',
    'milk_exclusion_periods'
  ] loop
    execute format(
      'create policy "Farm members can view %1$s" on public.%1$I for select to authenticated using (public.is_farm_member(farm_id))',
      target_table
    );
    execute format(
      'create policy "Farm editors can create %1$s" on public.%1$I for insert to authenticated with check (public.can_edit_farm(farm_id) and created_by = (select auth.uid()))',
      target_table
    );
    execute format(
      'create policy "Farm editors can update %1$s" on public.%1$I for update to authenticated using (public.can_edit_farm(farm_id)) with check (public.can_edit_farm(farm_id))',
      target_table
    );
  end loop;
end;
$$;

create function public.confirm_treatment_with_milk_exclusion(
  target_farm_id uuid,
  target_animal_id uuid,
  target_medication_id uuid,
  treatment_type text,
  treatment_description text,
  treatment_dosage text default null,
  administered_by_name text default null,
  administered_on date default current_date,
  treatment_notes text default null
)
returns table (treatment_id uuid, exclusion_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  medication_row public.medications%rowtype;
  new_treatment_id uuid := gen_random_uuid();
  new_exclusion_id uuid;
  meat_end_date date;
  milk_end_date date;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  if not exists (select 1 from public.farms where id = target_farm_id and farm_type = 'dairy_cattle') then
    raise exception 'dairy_farm_required';
  end if;
  if not exists (select 1 from public.animals where id = target_animal_id and farm_id = target_farm_id) then
    raise exception 'animal_not_found';
  end if;

  select * into medication_row from public.medications
  where id = target_medication_id and farm_id = target_farm_id;
  if medication_row.id is null then
    raise exception 'medication_not_found';
  end if;

  meat_end_date := case when medication_row.withdrawal_days_meat is null then null
    else administered_on + ceil(medication_row.withdrawal_days_meat)::integer end;
  milk_end_date := case when medication_row.withdrawal_days_milk is null then null
    else administered_on + ceil(medication_row.withdrawal_days_milk)::integer end;

  insert into public.treatments (
    id, farm_id, animal_id, medication_id, type, description, dosage,
    administered_by, treatment_date, withdrawal_end_date,
    withdrawal_end_date_meat, withdrawal_end_date_milk, status, notes, created_by
  ) values (
    new_treatment_id, target_farm_id, target_animal_id, target_medication_id,
    treatment_type, trim(treatment_description), nullif(trim(treatment_dosage), ''),
    nullif(trim(administered_by_name), ''), administered_on, meat_end_date,
    meat_end_date, milk_end_date, 'completed', nullif(trim(treatment_notes), ''), auth.uid()
  );

  if medication_row.withdrawal_days_milk is not null and medication_row.withdrawal_days_milk > 0 then
    new_exclusion_id := gen_random_uuid();
    insert into public.milk_exclusion_periods (
      id, farm_id, animal_id, starts_at, expected_ends_at, origin, treatment_id,
      reason, destination, status, created_by, updated_by
    ) values (
      new_exclusion_id, target_farm_id, target_animal_id, administered_on::timestamptz,
      (milk_end_date + 1)::timestamptz, 'treatment', new_treatment_id,
      'Periodo de retirada de leche por tratamiento', 'separated', 'active', auth.uid(), auth.uid()
    );
  end if;

  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (target_farm_id, auth.uid(), 'user', 'treatment.confirmed_with_milk_exclusion', 'treatment', new_treatment_id,
    jsonb_build_object('milkExclusionCreated', new_exclusion_id is not null));

  return query select new_treatment_id, new_exclusion_id;
end;
$$;

revoke execute on function public.confirm_treatment_with_milk_exclusion(uuid, uuid, uuid, text, text, text, text, date, text) from public;
grant execute on function public.confirm_treatment_with_milk_exclusion(uuid, uuid, uuid, text, text, text, text, date, text) to authenticated;

create function public.create_milk_settlement_with_lines(
  target_farm_id uuid,
  buyer_contact_id_input uuid,
  period_start_input date,
  period_end_input date,
  settled_liters_input numeric,
  base_amount_input numeric,
  tax_amount_input numeric,
  withholding_amount_input numeric,
  total_amount_input numeric,
  settlement_lines_input jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_settlement_id uuid := gen_random_uuid();
  line_item jsonb;
  line_total numeric := 0;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  if not exists (select 1 from public.farms where id = target_farm_id and farm_type = 'dairy_cattle') then
    raise exception 'dairy_farm_required';
  end if;
  if jsonb_typeof(settlement_lines_input) <> 'array' or jsonb_array_length(settlement_lines_input) = 0 then
    raise exception 'milk_settlement_lines_required';
  end if;

  for line_item in select value from jsonb_array_elements(settlement_lines_input) loop
    line_total := line_total + (line_item->>'amount')::numeric;
  end loop;
  if abs(line_total - total_amount_input) > 0.02 then
    raise exception 'milk_settlement_lines_mismatch';
  end if;

  insert into public.milk_settlements (
    id, farm_id, buyer_contact_id, period_start, period_end, settled_liters,
    base_amount, tax_amount, withholding_amount, total_amount, status,
    created_by, updated_by, confirmed_by, confirmed_at
  ) values (
    new_settlement_id, target_farm_id, buyer_contact_id_input,
    period_start_input, period_end_input, settled_liters_input,
    base_amount_input, tax_amount_input, withholding_amount_input,
    total_amount_input, 'confirmed', auth.uid(), auth.uid(), auth.uid(), now()
  );

  for line_item in select value from jsonb_array_elements(settlement_lines_input) loop
    insert into public.milk_settlement_lines (
      farm_id, settlement_id, line_type, description, amount, created_by
    ) values (
      target_farm_id,
      new_settlement_id,
      line_item->>'type',
      nullif(trim(line_item->>'description'), ''),
      (line_item->>'amount')::numeric,
      auth.uid()
    );
  end loop;

  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (target_farm_id, auth.uid(), 'user', 'milk_settlement.confirmed', 'milk_settlement', new_settlement_id,
    jsonb_build_object('settledLiters', settled_liters_input, 'lineCount', jsonb_array_length(settlement_lines_input)));
  return new_settlement_id;
end;
$$;

revoke execute on function public.create_milk_settlement_with_lines(uuid, uuid, date, date, numeric, numeric, numeric, numeric, numeric, jsonb) from public;
grant execute on function public.create_milk_settlement_with_lines(uuid, uuid, date, date, numeric, numeric, numeric, numeric, numeric, jsonb) to authenticated;

create function public.create_milk_contract_with_version(
  target_farm_id uuid,
  buyer_contact_id_input uuid,
  valid_from_input date,
  valid_to_input date,
  price_type_input text,
  contracted_liters_input numeric,
  price_formula_input text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_contract_id uuid := gen_random_uuid();
  new_version_id uuid := gen_random_uuid();
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  if not exists (select 1 from public.farms where id = target_farm_id and farm_type = 'dairy_cattle') then
    raise exception 'dairy_farm_required';
  end if;
  if valid_to_input is not null and valid_to_input < valid_from_input then
    raise exception 'milk_contract_dates_invalid';
  end if;
  if price_type_input not in ('fixed', 'variable', 'mixed') then
    raise exception 'milk_contract_price_type_invalid';
  end if;

  insert into public.milk_contracts (
    id, farm_id, buyer_contact_id, species, status, created_by, updated_by
  ) values (
    new_contract_id, target_farm_id, buyer_contact_id_input, 'bovine', 'active', auth.uid(), auth.uid()
  );

  insert into public.milk_contract_versions (
    id, farm_id, contract_id, version_number, valid_from, valid_to,
    contracted_liters, price_type, price_formula, status,
    confirmed_by, confirmed_at, created_by, updated_by
  ) values (
    new_version_id, target_farm_id, new_contract_id, 1, valid_from_input,
    valid_to_input, contracted_liters_input, price_type_input,
    nullif(trim(price_formula_input), ''), 'confirmed', auth.uid(), now(), auth.uid(), auth.uid()
  );

  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (target_farm_id, auth.uid(), 'user', 'milk_contract.version_confirmed', 'milk_contract', new_contract_id,
    jsonb_build_object('versionId', new_version_id, 'versionNumber', 1));
  return new_contract_id;
end;
$$;

revoke execute on function public.create_milk_contract_with_version(uuid, uuid, date, date, text, numeric, text) from public;
grant execute on function public.create_milk_contract_with_version(uuid, uuid, date, date, text, numeric, text) to authenticated;

create function public.create_transaction_draft_from_milk_settlement(
  target_farm_id uuid,
  target_settlement_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  settlement_row public.milk_settlements%rowtype;
  new_transaction_id uuid;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;

  select * into settlement_row from public.milk_settlements
  where id = target_settlement_id and farm_id = target_farm_id and status = 'confirmed'
  for update;
  if settlement_row.id is null then
    raise exception 'milk_settlement_confirmed_required';
  end if;
  if settlement_row.transaction_id is not null then
    return settlement_row.transaction_id;
  end if;

  new_transaction_id := gen_random_uuid();
  insert into public.transactions (
    id, farm_id, document_id, contact_id, created_by, type, status, date,
    description, category, base_amount, tax_amount, total_amount, currency, notes
  ) values (
    new_transaction_id, target_farm_id, settlement_row.document_id,
    settlement_row.buyer_contact_id, auth.uid(), 'income', 'draft',
    settlement_row.period_end, 'Liquidación de leche', 'sales',
    settlement_row.base_amount, settlement_row.tax_amount,
    settlement_row.total_amount, settlement_row.currency,
    'Borrador creado desde liquidación lechera; requiere revisión del usuario.'
  );

  update public.milk_settlements
  set transaction_id = new_transaction_id, updated_by = auth.uid()
  where id = target_settlement_id and farm_id = target_farm_id;

  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (target_farm_id, auth.uid(), 'user', 'milk_settlement.transaction_draft_created', 'milk_settlement', target_settlement_id,
    jsonb_build_object('transactionId', new_transaction_id));

  return new_transaction_id;
end;
$$;

revoke execute on function public.create_transaction_draft_from_milk_settlement(uuid, uuid) from public;
grant execute on function public.create_transaction_draft_from_milk_settlement(uuid, uuid) to authenticated;

create function public.transition_dairy_lactation(
  target_farm_id uuid,
  target_lactation_id uuid,
  target_status text,
  transition_date date,
  transition_reason text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  lactation_row public.dairy_lactations%rowtype;
  audit_action text;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  if target_status not in ('dry', 'closed', 'cancelled') then
    raise exception 'dairy_lactation_transition_invalid';
  end if;

  select * into lactation_row
  from public.dairy_lactations
  where id = target_lactation_id and farm_id = target_farm_id
  for update;
  if lactation_row.id is null then
    raise exception 'dairy_lactation_not_found';
  end if;
  if lactation_row.status not in ('active', 'dry')
    or (target_status = 'dry' and lactation_row.status <> 'active') then
    raise exception 'dairy_lactation_transition_invalid';
  end if;
  if transition_date is null or transition_date < lactation_row.start_date or transition_date > current_date then
    raise exception 'dairy_lactation_dates_invalid';
  end if;

  if target_status = 'dry' then
    update public.dairy_lactations
    set status = 'dry', dry_date = transition_date,
      close_reason = nullif(trim(transition_reason), ''), updated_by = auth.uid()
    where id = target_lactation_id and farm_id = target_farm_id;
    audit_action := 'dairy_lactation.dried';
  elsif target_status = 'closed' then
    update public.dairy_lactations
    set status = 'closed', closed_date = transition_date,
      close_reason = nullif(trim(transition_reason), ''), updated_by = auth.uid()
    where id = target_lactation_id and farm_id = target_farm_id;
    audit_action := 'dairy_lactation.closed';
  else
    if nullif(trim(transition_reason), '') is null then
      raise exception 'dairy_lactation_cancel_reason_required';
    end if;
    update public.dairy_lactations
    set status = 'cancelled', closed_date = transition_date,
      close_reason = trim(transition_reason), updated_by = auth.uid()
    where id = target_lactation_id and farm_id = target_farm_id;
    audit_action := 'dairy_lactation.cancelled';
  end if;

  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (target_farm_id, auth.uid(), 'user', audit_action, 'dairy_lactation', target_lactation_id,
    jsonb_build_object('status', target_status, 'date', transition_date, 'reasonProvided', nullif(trim(transition_reason), '') is not null));
end;
$$;

revoke execute on function public.transition_dairy_lactation(uuid, uuid, text, date, text) from public;
grant execute on function public.transition_dairy_lactation(uuid, uuid, text, date, text) to authenticated;

create function public.complete_milk_exclusion(
  target_farm_id uuid,
  target_exclusion_id uuid,
  actual_end_at timestamptz
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  exclusion_row public.milk_exclusion_periods%rowtype;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  select * into exclusion_row
  from public.milk_exclusion_periods
  where id = target_exclusion_id and farm_id = target_farm_id
  for update;
  if exclusion_row.id is null then
    raise exception 'milk_exclusion_not_found';
  end if;
  if exclusion_row.status <> 'active' then
    raise exception 'milk_exclusion_active_required';
  end if;
  if actual_end_at is null or actual_end_at < exclusion_row.starts_at or actual_end_at > now() then
    raise exception 'milk_exclusion_end_invalid';
  end if;

  update public.milk_exclusion_periods
  set status = 'completed', actual_ends_at = actual_end_at, updated_by = auth.uid()
  where id = target_exclusion_id and farm_id = target_farm_id;

  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (target_farm_id, auth.uid(), 'user', 'milk_exclusion.completed', 'milk_exclusion_period', target_exclusion_id,
    jsonb_build_object('actualEndsAt', actual_end_at));
end;
$$;

revoke execute on function public.complete_milk_exclusion(uuid, uuid, timestamptz) from public;
grant execute on function public.complete_milk_exclusion(uuid, uuid, timestamptz) to authenticated;

create function public.transition_dairy_record(
  target_farm_id uuid,
  target_record_type text,
  target_record_id uuid,
  target_status text,
  transition_reason text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_status text;
  audit_action text;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  if target_record_type not in ('production', 'sample') or target_status not in ('confirmed', 'cancelled') then
    raise exception 'dairy_record_transition_invalid';
  end if;

  if target_record_type = 'production' then
    select status into current_status from public.milk_production_records
    where id = target_record_id and farm_id = target_farm_id for update;
  else
    select status into current_status from public.milk_samples
    where id = target_record_id and farm_id = target_farm_id for update;
  end if;
  if current_status is null then
    raise exception 'dairy_record_not_found';
  end if;
  if current_status = 'cancelled' or target_status = current_status
    or (target_status = 'confirmed' and current_status <> 'draft') then
    raise exception 'dairy_record_transition_invalid';
  end if;
  if target_status = 'cancelled' and nullif(trim(transition_reason), '') is null then
    raise exception 'dairy_record_cancel_reason_required';
  end if;

  if target_record_type = 'production' then
    update public.milk_production_records
    set status = target_status,
      updated_by = auth.uid(),
      confirmed_by = case when target_status = 'confirmed' then auth.uid() else confirmed_by end,
      confirmed_at = case when target_status = 'confirmed' then now() else confirmed_at end
    where id = target_record_id and farm_id = target_farm_id;
  else
    update public.milk_samples
    set status = target_status,
      updated_by = auth.uid(),
      confirmed_by = case when target_status = 'confirmed' then auth.uid() else confirmed_by end,
      confirmed_at = case when target_status = 'confirmed' then now() else confirmed_at end
    where id = target_record_id and farm_id = target_farm_id;
  end if;

  audit_action := case when target_status = 'confirmed' then 'dairy_record.confirmed' else 'dairy_record.cancelled' end;
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (target_farm_id, auth.uid(), 'user', audit_action, 'dairy_' || target_record_type, target_record_id,
    jsonb_build_object('recordType', target_record_type, 'reasonProvided', nullif(trim(transition_reason), '') is not null));
end;
$$;

revoke execute on function public.transition_dairy_record(uuid, text, uuid, text, text) from public;
grant execute on function public.transition_dairy_record(uuid, text, uuid, text, text) to authenticated;

create function public.archive_dairy_tank(target_farm_id uuid, target_tank_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_status text;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  select status into current_status
  from public.dairy_tanks
  where id = target_tank_id and farm_id = target_farm_id
  for update;
  if current_status is null then
    raise exception 'dairy_tank_not_found';
  end if;
  if current_status <> 'active' then
    raise exception 'dairy_tank_active_required';
  end if;

  update public.dairy_tanks
  set status = 'archived', updated_by = auth.uid()
  where id = target_tank_id and farm_id = target_farm_id;

  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', 'dairy_tank.archived', 'dairy_tank', target_tank_id, '{}'::jsonb);
end;
$$;

revoke execute on function public.archive_dairy_tank(uuid, uuid) from public;
grant execute on function public.archive_dairy_tank(uuid, uuid) to authenticated;

create function public.create_milk_delivery_with_tanks(
  target_farm_id uuid,
  delivery_input jsonb,
  target_tank_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  delivery_id uuid := gen_random_uuid();
  tank_id_value uuid;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  if coalesce(array_length(target_tank_ids, 1), 0) = 0 then
    raise exception 'milk_delivery_tank_required';
  end if;
  if nullif(delivery_input->>'collectedAt', '') is null
    or coalesce((delivery_input->>'liters')::numeric, 0) <= 0 then
    raise exception 'milk_delivery_input_invalid';
  end if;
  if coalesce(nullif(delivery_input->>'status', ''), 'collected') not in ('planned', 'collected') then
    raise exception 'milk_delivery_status_invalid';
  end if;

  insert into public.milk_deliveries(
    id, farm_id, collected_at, liters, buyer_contact_id, operator_name,
    tanker_identifier, receipt_number, temperature_c, visual_inspection,
    cleaning_record, sample_taken, sampler_reference, onsite_inhibitors_status,
    status, created_by, updated_by
  ) values (
    delivery_id, target_farm_id, (delivery_input->>'collectedAt')::timestamptz,
    (delivery_input->>'liters')::numeric, nullif(delivery_input->>'buyerContactId', '')::uuid,
    nullif(trim(delivery_input->>'operatorName'), ''), nullif(trim(delivery_input->>'tankerIdentifier'), ''),
    nullif(trim(delivery_input->>'receiptNumber'), ''), nullif(delivery_input->>'temperatureC', '')::numeric,
    nullif(trim(delivery_input->>'visualInspection'), ''), nullif(trim(delivery_input->>'cleaningRecord'), ''),
    case when delivery_input ? 'sampleTaken' then (delivery_input->>'sampleTaken')::boolean else null end,
    nullif(trim(delivery_input->>'samplerReference'), ''), coalesce(nullif(delivery_input->>'inhibitorsStatus', ''), 'not_tested'),
    coalesce(nullif(delivery_input->>'status', ''), 'collected'), auth.uid(), auth.uid()
  );

  foreach tank_id_value in array target_tank_ids loop
    if not exists (
      select 1 from public.dairy_tanks
      where id = tank_id_value and farm_id = target_farm_id and status = 'active'
    ) then raise exception 'milk_delivery_tank_invalid'; end if;
    insert into public.milk_delivery_tanks(farm_id, delivery_id, tank_id, created_by)
    values(target_farm_id, delivery_id, tank_id_value, auth.uid());
  end loop;

  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', 'milk_delivery.created', 'milk_delivery', delivery_id,
    jsonb_build_object('tankCount', array_length(target_tank_ids, 1)));
  return delivery_id;
end;
$$;

revoke execute on function public.create_milk_delivery_with_tanks(uuid, jsonb, uuid[]) from public;
grant execute on function public.create_milk_delivery_with_tanks(uuid, jsonb, uuid[]) to authenticated;

create function public.transition_milk_delivery(
  target_farm_id uuid,
  target_delivery_id uuid,
  target_status text,
  transition_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_status text;
  audit_action text;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  if target_status not in ('collected', 'rejected', 'cancelled') then
    raise exception 'milk_delivery_transition_invalid';
  end if;

  select status into current_status
  from public.milk_deliveries
  where id = target_delivery_id and farm_id = target_farm_id
  for update;
  if current_status is null then
    raise exception 'milk_delivery_not_found';
  end if;
  if current_status in ('rejected', 'cancelled')
    or current_status = target_status
    or (target_status = 'collected' and current_status <> 'planned') then
    raise exception 'milk_delivery_transition_invalid';
  end if;
  if target_status in ('rejected', 'cancelled')
    and nullif(trim(transition_reason), '') is null then
    raise exception 'milk_delivery_reason_required';
  end if;

  update public.milk_deliveries
  set status = target_status,
    rejection_reason = case
      when target_status in ('rejected', 'cancelled') then trim(transition_reason)
      else null
    end,
    updated_by = auth.uid()
  where id = target_delivery_id and farm_id = target_farm_id;

  audit_action := case target_status
    when 'collected' then 'milk_delivery.collected'
    when 'rejected' then 'milk_delivery.rejected'
    else 'milk_delivery.cancelled'
  end;
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', audit_action, 'milk_delivery', target_delivery_id,
    jsonb_build_object('previousStatus', current_status, 'reasonProvided', nullif(trim(transition_reason), '') is not null));
end;
$$;

revoke execute on function public.transition_milk_delivery(uuid, uuid, text, text) from public;
grant execute on function public.transition_milk_delivery(uuid, uuid, text, text) to authenticated;

create function public.transition_milk_contract(
  target_farm_id uuid,
  target_contract_id uuid,
  target_status text,
  transition_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_status text;
  audit_action text;
begin
  if not public.can_edit_farm(target_farm_id) then
    raise exception 'farm_permission_denied';
  end if;
  if target_status not in ('terminated', 'cancelled')
    or nullif(trim(transition_reason), '') is null then
    raise exception 'milk_contract_transition_invalid';
  end if;

  select status into current_status
  from public.milk_contracts
  where id = target_contract_id and farm_id = target_farm_id
  for update;
  if current_status is null then
    raise exception 'milk_contract_not_found';
  end if;
  if current_status not in ('draft', 'active')
    or (current_status = 'draft' and target_status <> 'cancelled') then
    raise exception 'milk_contract_transition_invalid';
  end if;

  update public.milk_contracts
  set status = target_status, updated_by = auth.uid()
  where id = target_contract_id and farm_id = target_farm_id;

  audit_action := case target_status
    when 'terminated' then 'milk_contract.terminated'
    else 'milk_contract.cancelled'
  end;
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', audit_action, 'milk_contract', target_contract_id,
    jsonb_build_object('previousStatus', current_status, 'reason', trim(transition_reason)));
end;
$$;

revoke execute on function public.transition_milk_contract(uuid, uuid, text, text) from public;
grant execute on function public.transition_milk_contract(uuid, uuid, text, text) to authenticated;
