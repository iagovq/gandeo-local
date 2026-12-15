-- Phase 3: advanced dairy records, deterministic forecast snapshots and optional processing.

alter table public.feed_plans drop constraint feed_plans_stage_check;
alter table public.feed_plans add constraint feed_plans_stage_check check (
  stage in (
    'calf', 'heifer', 'nurse', 'breeding_female', 'fattening', 'maintenance', 'custom',
    'lactating', 'dry_cow', 'transition', 'dairy_calf'
  )
);

create table public.udder_health_events (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  occurred_at timestamptz not null,
  event_kind text not null,
  quarter text null,
  severity text not null default 'unknown',
  observations text not null,
  sample_id uuid null,
  treatment_id uuid null,
  status text not null default 'open',
  source text not null default 'manual',
  evidence_level text not null default 'observed',
  clinical_boundary text not null default 'not_a_diagnosis',
  resolved_at timestamptz null,
  created_by uuid not null references auth.users(id) on delete cascade,
  updated_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint udder_health_events_id_farm_key unique (id, farm_id),
  constraint udder_health_events_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete cascade,
  constraint udder_health_events_sample_farm_fk foreign key (sample_id, farm_id)
    references public.milk_samples(id, farm_id) on delete set null,
  constraint udder_health_events_treatment_farm_fk foreign key (treatment_id, farm_id)
    references public.treatments(id, farm_id) on delete set null,
  constraint udder_health_events_kind_check check (event_kind in ('clinical_mastitis', 'subclinical_indicator', 'injury', 'edema', 'other')),
  constraint udder_health_events_quarter_check check (quarter is null or quarter in ('front_left', 'front_right', 'rear_left', 'rear_right', 'multiple', 'unknown')),
  constraint udder_health_events_severity_check check (severity in ('mild', 'moderate', 'severe', 'unknown')),
  constraint udder_health_events_status_check check (status in ('open', 'monitoring', 'resolved', 'cancelled')),
  constraint udder_health_events_source_check check (source in ('manual', 'document', 'import')),
  constraint udder_health_events_observations_check check (length(trim(observations)) > 0),
  constraint udder_health_events_resolution_check check (resolved_at is null or resolved_at >= occurred_at)
);

alter table public.milk_exclusion_periods
  add constraint milk_exclusions_udder_event_farm_fk
  foreign key (udder_health_event_id, farm_id)
  references public.udder_health_events(id, farm_id) on delete set null;

create table public.dairy_forecast_snapshots (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  fiscal_year integer not null,
  scenario text not null,
  forecast_input jsonb not null,
  forecast_output jsonb not null,
  engine_version text not null,
  status text not null default 'draft',
  confirmed_by uuid null references auth.users(id) on delete set null,
  confirmed_at timestamptz null,
  created_by uuid not null references auth.users(id) on delete cascade,
  updated_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dairy_forecast_snapshots_id_farm_key unique (id, farm_id),
  constraint dairy_forecast_year_check check (fiscal_year between 2000 and 2200),
  constraint dairy_forecast_scenario_check check (scenario in ('conservative', 'base', 'favorable')),
  constraint dairy_forecast_status_check check (status in ('draft', 'confirmed', 'cancelled')),
  constraint dairy_forecast_confirmation_check check ((status = 'confirmed') = (confirmed_at is not null and confirmed_by is not null))
);

create table public.dairy_cuaderno_entries (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  occurred_at timestamptz not null,
  activity_type text not null,
  animal_id uuid null,
  tank_id uuid null,
  quantity_liters numeric(14,3) null,
  description text not null,
  source_record_type text null,
  source_record_id uuid null,
  status text not null default 'confirmed',
  created_by uuid not null references auth.users(id) on delete cascade,
  updated_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dairy_cuaderno_entries_id_farm_key unique (id, farm_id),
  constraint dairy_cuaderno_entries_animal_farm_fk foreign key (animal_id, farm_id)
    references public.animals(id, farm_id) on delete set null,
  constraint dairy_cuaderno_entries_tank_farm_fk foreign key (tank_id, farm_id)
    references public.dairy_tanks(id, farm_id) on delete set null,
  constraint dairy_cuaderno_activity_check check (activity_type in ('milking', 'milk_discard', 'milk_separation', 'tank_cleaning', 'quality_sample', 'pickup', 'udder_observation', 'processing', 'other')),
  constraint dairy_cuaderno_quantity_check check (quantity_liters is null or quantity_liters > 0),
  constraint dairy_cuaderno_description_check check (length(trim(description)) > 0),
  constraint dairy_cuaderno_status_check check (status in ('draft', 'confirmed', 'cancelled'))
);

create table public.dairy_products (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  category text not null,
  base_unit text not null,
  active boolean not null default true,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  updated_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dairy_products_id_farm_key unique (id, farm_id),
  constraint dairy_products_name_check check (length(trim(name)) > 0),
  constraint dairy_products_category_check check (category in ('milk', 'cheese', 'yogurt', 'kefir', 'butter', 'cream', 'ice_cream', 'curd', 'whey', 'other')),
  constraint dairy_products_unit_check check (base_unit in ('kg', 'l', 'unit')),
  constraint dairy_products_farm_name_key unique (farm_id, name)
);

create table public.dairy_batches (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  product_id uuid not null,
  batch_code text not null,
  started_at timestamptz not null,
  completed_at timestamptz null,
  status text not null default 'draft',
  process_notes text null,
  withdrawal_reason text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  updated_by uuid not null references auth.users(id) on delete cascade,
  confirmed_by uuid null references auth.users(id) on delete set null,
  confirmed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dairy_batches_id_farm_key unique (id, farm_id),
  constraint dairy_batches_product_farm_fk foreign key (product_id, farm_id)
    references public.dairy_products(id, farm_id) on delete restrict,
  constraint dairy_batches_code_check check (length(trim(batch_code)) > 0),
  constraint dairy_batches_farm_code_key unique (farm_id, batch_code),
  constraint dairy_batches_status_check check (status in ('draft', 'in_progress', 'completed', 'cancelled', 'withdrawn')),
  constraint dairy_batches_dates_check check (completed_at is null or completed_at >= started_at),
  constraint dairy_batches_withdrawal_check check (status <> 'withdrawn' or length(trim(withdrawal_reason)) > 0)
);

create table public.dairy_batch_milk_inputs (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  batch_id uuid not null,
  source_kind text not null,
  tank_id uuid null,
  delivery_id uuid null,
  production_record_id uuid null,
  source_reference text null,
  liters numeric(14,3) not null,
  contains_excluded_milk boolean not null default false,
  collected_at timestamptz null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint dairy_batch_milk_inputs_id_farm_key unique (id, farm_id),
  constraint dairy_batch_milk_inputs_batch_farm_fk foreign key (batch_id, farm_id)
    references public.dairy_batches(id, farm_id) on delete cascade,
  constraint dairy_batch_milk_inputs_tank_farm_fk foreign key (tank_id, farm_id)
    references public.dairy_tanks(id, farm_id) on delete restrict,
  constraint dairy_batch_milk_inputs_delivery_farm_fk foreign key (delivery_id, farm_id)
    references public.milk_deliveries(id, farm_id) on delete restrict,
  constraint dairy_batch_milk_inputs_production_farm_fk foreign key (production_record_id, farm_id)
    references public.milk_production_records(id, farm_id) on delete restrict,
  constraint dairy_batch_milk_inputs_source_check check (source_kind in ('tank', 'delivery', 'production_record', 'manual')),
  constraint dairy_batch_milk_inputs_liters_check check (liters > 0),
  constraint dairy_batch_milk_inputs_reference_check check (
    (source_kind = 'tank' and tank_id is not null and delivery_id is null and production_record_id is null)
    or (source_kind = 'delivery' and delivery_id is not null and tank_id is null and production_record_id is null)
    or (source_kind = 'production_record' and production_record_id is not null and tank_id is null and delivery_id is null)
    or (source_kind = 'manual' and source_reference is not null and tank_id is null and delivery_id is null and production_record_id is null)
  )
);

create table public.dairy_batch_ingredients (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  batch_id uuid not null,
  ingredient_name text not null,
  supplier_lot text null,
  quantity numeric(14,3) not null,
  unit text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint dairy_batch_ingredients_id_farm_key unique (id, farm_id),
  constraint dairy_batch_ingredients_batch_farm_fk foreign key (batch_id, farm_id)
    references public.dairy_batches(id, farm_id) on delete cascade,
  constraint dairy_batch_ingredients_name_check check (length(trim(ingredient_name)) > 0),
  constraint dairy_batch_ingredients_quantity_check check (quantity > 0),
  constraint dairy_batch_ingredients_unit_check check (unit in ('kg', 'g', 'l', 'ml', 'unit'))
);

create table public.dairy_batch_outputs (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  batch_id uuid not null,
  product_id uuid not null,
  lot_code text not null,
  quantity numeric(14,3) not null,
  unit text not null,
  destination text not null default 'stock',
  best_before_date date null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint dairy_batch_outputs_id_farm_key unique (id, farm_id),
  constraint dairy_batch_outputs_trace_key unique (id, farm_id, product_id, batch_id),
  constraint dairy_batch_outputs_batch_farm_fk foreign key (batch_id, farm_id)
    references public.dairy_batches(id, farm_id) on delete cascade,
  constraint dairy_batch_outputs_product_farm_fk foreign key (product_id, farm_id)
    references public.dairy_products(id, farm_id) on delete restrict,
  constraint dairy_batch_outputs_lot_check check (length(trim(lot_code)) > 0),
  constraint dairy_batch_outputs_quantity_check check (quantity > 0),
  constraint dairy_batch_outputs_unit_check check (unit in ('kg', 'l', 'unit')),
  constraint dairy_batch_outputs_destination_check check (destination in ('stock', 'sold', 'internal', 'waste', 'other')),
  constraint dairy_batch_outputs_farm_lot_key unique (farm_id, lot_code)
);

create table public.dairy_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  product_id uuid not null,
  batch_id uuid not null,
  output_id uuid not null,
  movement_type text not null,
  quantity numeric(14,3) not null,
  unit text not null,
  occurred_at timestamptz not null default now(),
  destination text null,
  adjustment_reason text null,
  allows_negative_stock boolean not null default false,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint dairy_inventory_movements_id_farm_key unique (id, farm_id),
  constraint dairy_inventory_movements_product_farm_fk foreign key (product_id, farm_id)
    references public.dairy_products(id, farm_id) on delete restrict,
  constraint dairy_inventory_movements_batch_farm_fk foreign key (batch_id, farm_id)
    references public.dairy_batches(id, farm_id) on delete restrict,
  constraint dairy_inventory_movements_output_farm_fk foreign key (output_id, farm_id)
    references public.dairy_batch_outputs(id, farm_id) on delete restrict,
  constraint dairy_inventory_movements_trace_fk foreign key (output_id, farm_id, product_id, batch_id)
    references public.dairy_batch_outputs(id, farm_id, product_id, batch_id) on delete restrict,
  constraint dairy_inventory_movement_type_check check (movement_type in ('production', 'sale', 'own_use', 'sample', 'loss', 'discard', 'adjustment_in', 'adjustment_out', 'return', 'withdrawal')),
  constraint dairy_inventory_quantity_check check (quantity > 0),
  constraint dairy_inventory_unit_check check (unit in ('kg', 'l', 'unit')),
  constraint dairy_inventory_adjustment_check check (
    (not allows_negative_stock or length(trim(adjustment_reason)) > 0)
    and (movement_type not in ('adjustment_in', 'adjustment_out') or length(trim(adjustment_reason)) > 0)
  )
);

create index udder_health_events_farm_occurred_idx on public.udder_health_events(farm_id, occurred_at desc);
create index udder_health_events_animal_status_idx on public.udder_health_events(farm_id, animal_id, status);
create index udder_health_events_sample_idx on public.udder_health_events(sample_id) where sample_id is not null;
create index udder_health_events_treatment_idx on public.udder_health_events(treatment_id) where treatment_id is not null;
create index milk_exclusion_periods_udder_event_idx on public.milk_exclusion_periods(udder_health_event_id) where udder_health_event_id is not null;
create index dairy_forecast_snapshots_farm_year_idx on public.dairy_forecast_snapshots(farm_id, fiscal_year desc, created_at desc);
create index dairy_cuaderno_entries_farm_occurred_idx on public.dairy_cuaderno_entries(farm_id, occurred_at desc);
create unique index dairy_cuaderno_source_unique on public.dairy_cuaderno_entries(farm_id, source_record_type, source_record_id, activity_type)
  where source_record_type is not null and source_record_id is not null;
create index dairy_cuaderno_entries_animal_idx on public.dairy_cuaderno_entries(animal_id) where animal_id is not null;
create index dairy_cuaderno_entries_tank_idx on public.dairy_cuaderno_entries(tank_id) where tank_id is not null;
create index dairy_products_farm_active_idx on public.dairy_products(farm_id, active, name);
create index dairy_batches_farm_started_idx on public.dairy_batches(farm_id, started_at desc);
create index dairy_batches_product_status_idx on public.dairy_batches(farm_id, product_id, status);
create index dairy_batch_milk_inputs_batch_idx on public.dairy_batch_milk_inputs(batch_id);
create index dairy_batch_milk_inputs_tank_idx on public.dairy_batch_milk_inputs(tank_id) where tank_id is not null;
create index dairy_batch_milk_inputs_delivery_idx on public.dairy_batch_milk_inputs(delivery_id) where delivery_id is not null;
create index dairy_batch_milk_inputs_production_idx on public.dairy_batch_milk_inputs(production_record_id) where production_record_id is not null;
create index dairy_batch_ingredients_batch_idx on public.dairy_batch_ingredients(batch_id);
create index dairy_batch_outputs_batch_idx on public.dairy_batch_outputs(batch_id);
create index dairy_batch_outputs_product_idx on public.dairy_batch_outputs(farm_id, product_id);
create index dairy_inventory_product_time_idx on public.dairy_inventory_movements(farm_id, product_id, occurred_at desc);
create index dairy_inventory_batch_idx on public.dairy_inventory_movements(batch_id) where batch_id is not null;
create index dairy_inventory_output_idx on public.dairy_inventory_movements(output_id) where output_id is not null;

create trigger set_udder_health_events_updated_at before update on public.udder_health_events for each row execute function public.set_updated_at();
create trigger set_dairy_forecast_snapshots_updated_at before update on public.dairy_forecast_snapshots for each row execute function public.set_updated_at();
create trigger set_dairy_cuaderno_entries_updated_at before update on public.dairy_cuaderno_entries for each row execute function public.set_updated_at();
create trigger set_dairy_products_updated_at before update on public.dairy_products for each row execute function public.set_updated_at();
create trigger set_dairy_batches_updated_at before update on public.dairy_batches for each row execute function public.set_updated_at();

create function public.prevent_referenced_dairy_product_identity_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (new.category is distinct from old.category or new.base_unit is distinct from old.base_unit)
    and (
      exists (select 1 from public.dairy_batches where farm_id = old.farm_id and product_id = old.id)
      or exists (select 1 from public.dairy_batch_outputs where farm_id = old.farm_id and product_id = old.id)
    ) then
    raise exception 'dairy_product_identity_in_use';
  end if;
  return new;
end;
$$;

revoke execute on function public.prevent_referenced_dairy_product_identity_change() from public;
create trigger protect_referenced_dairy_product_identity
before update on public.dairy_products
for each row execute function public.prevent_referenced_dairy_product_identity_change();

create function public.enforce_processing_enabled()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.farms f
    join public.farm_production_settings s on s.farm_id = f.id
    where f.id = new.farm_id and f.farm_type = 'dairy_cattle' and s.dairy_processing_enabled
  ) then raise exception 'dairy_processing_not_enabled'; end if;
  return new;
end;
$$;

create trigger enforce_dairy_products_processing before insert or update on public.dairy_products for each row execute function public.enforce_processing_enabled();
create trigger enforce_dairy_batches_processing before insert or update on public.dairy_batches for each row execute function public.enforce_processing_enabled();

create function public.prevent_completed_dairy_batch_rewrite()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.status in ('completed', 'withdrawn') and (
    new.product_id is distinct from old.product_id or new.batch_code is distinct from old.batch_code
    or new.started_at is distinct from old.started_at or new.completed_at is distinct from old.completed_at
    or new.process_notes is distinct from old.process_notes or new.status not in (old.status, 'withdrawn')
  ) then raise exception 'completed_dairy_batch_immutable'; end if;
  return new;
end;
$$;
create trigger prevent_completed_dairy_batch_rewrite before update on public.dairy_batches for each row execute function public.prevent_completed_dairy_batch_rewrite();

create function public.prevent_completed_dairy_child_rewrite()
returns trigger language plpgsql set search_path = public as $$
declare target_batch_id uuid; target_farm_id uuid;
begin
  if tg_op = 'DELETE' then target_batch_id := old.batch_id; target_farm_id := old.farm_id;
  else target_batch_id := new.batch_id; target_farm_id := new.farm_id; end if;
  if exists (select 1 from public.dairy_batches where id = target_batch_id and farm_id = target_farm_id and status in ('completed', 'withdrawn'))
  then raise exception 'completed_dairy_batch_immutable'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger protect_dairy_batch_milk_inputs before insert or update or delete on public.dairy_batch_milk_inputs for each row execute function public.prevent_completed_dairy_child_rewrite();
create trigger protect_dairy_batch_ingredients before insert or update or delete on public.dairy_batch_ingredients for each row execute function public.prevent_completed_dairy_child_rewrite();
create trigger protect_dairy_batch_outputs before insert or update or delete on public.dairy_batch_outputs for each row execute function public.prevent_completed_dairy_child_rewrite();

create trigger prevent_confirmed_dairy_forecast_rewrite before update or delete on public.dairy_forecast_snapshots for each row execute function public.prevent_confirmed_dairy_record_rewrite();

alter table public.udder_health_events enable row level security;
alter table public.dairy_forecast_snapshots enable row level security;
alter table public.dairy_cuaderno_entries enable row level security;
alter table public.dairy_products enable row level security;
alter table public.dairy_batches enable row level security;
alter table public.dairy_batch_milk_inputs enable row level security;
alter table public.dairy_batch_ingredients enable row level security;
alter table public.dairy_batch_outputs enable row level security;
alter table public.dairy_inventory_movements enable row level security;

revoke all on public.udder_health_events, public.dairy_forecast_snapshots, public.dairy_cuaderno_entries,
  public.dairy_products, public.dairy_batches, public.dairy_batch_milk_inputs, public.dairy_batch_ingredients,
  public.dairy_batch_outputs, public.dairy_inventory_movements from anon;
grant select, insert, update on public.udder_health_events, public.dairy_forecast_snapshots, public.dairy_cuaderno_entries,
  public.dairy_products to authenticated;
grant select on public.dairy_batches, public.dairy_batch_milk_inputs, public.dairy_batch_ingredients,
  public.dairy_batch_outputs, public.dairy_inventory_movements to authenticated;

do $$
declare target_table text;
begin
  foreach target_table in array array[
    'udder_health_events', 'dairy_forecast_snapshots', 'dairy_cuaderno_entries',
    'dairy_products', 'dairy_batches', 'dairy_batch_milk_inputs', 'dairy_batch_ingredients',
    'dairy_batch_outputs', 'dairy_inventory_movements'
  ] loop
    execute format('create policy "Farm members can view %1$s" on public.%1$I for select to authenticated using (public.is_farm_member(farm_id))', target_table);
    execute format('create policy "Farm editors can create %1$s" on public.%1$I for insert to authenticated with check (public.can_edit_farm(farm_id) and created_by = (select auth.uid()))', target_table);
    execute format('create policy "Farm editors can update %1$s" on public.%1$I for update to authenticated using (public.can_edit_farm(farm_id)) with check (public.can_edit_farm(farm_id))', target_table);
  end loop;
end;
$$;

create function public.create_dairy_batch_draft(
  target_farm_id uuid, target_product_id uuid, batch_code_input text,
  started_at_input timestamptz, process_notes_input text,
  milk_inputs_input jsonb, ingredients_input jsonb, outputs_input jsonb
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  batch_id uuid := gen_random_uuid();
  input_row jsonb;
  ingredient_row jsonb;
  output_row jsonb;
  source_kind_value text;
  production_record_value uuid;
  contains_excluded_value boolean;
begin
  if not public.can_edit_farm(target_farm_id) then raise exception 'farm_permission_denied'; end if;
  if jsonb_typeof(milk_inputs_input) <> 'array' or jsonb_array_length(milk_inputs_input) = 0 then raise exception 'dairy_batch_milk_input_required'; end if;
  if jsonb_typeof(outputs_input) <> 'array' or jsonb_array_length(outputs_input) = 0 then raise exception 'dairy_batch_output_required'; end if;
  if not exists (
    select 1 from public.dairy_products
    where id = target_product_id and farm_id = target_farm_id and active
  ) then raise exception 'dairy_batch_product_invalid'; end if;
  insert into public.dairy_batches(id, farm_id, product_id, batch_code, started_at, status, process_notes, created_by, updated_by)
  values(batch_id, target_farm_id, target_product_id, trim(batch_code_input), started_at_input, 'draft', nullif(trim(process_notes_input), ''), auth.uid(), auth.uid());
  for input_row in select value from jsonb_array_elements(milk_inputs_input) loop
    source_kind_value := coalesce(input_row->>'sourceKind', 'manual');
    production_record_value := nullif(input_row->>'productionRecordId', '')::uuid;
    contains_excluded_value := false;
    if source_kind_value = 'production_record' then
      if not exists (
        select 1 from public.milk_production_records
        where id = production_record_value and farm_id = target_farm_id and status = 'confirmed'
      ) then raise exception 'dairy_batch_production_source_invalid'; end if;
      select exists (
        select 1
        from public.milk_production_records production
        join public.milk_exclusion_periods exclusion
          on exclusion.farm_id = production.farm_id
         and exclusion.animal_id = production.animal_id
         and exclusion.status <> 'cancelled'
         and exclusion.starts_at < production.record_date::timestamptz + interval '1 day'
         and coalesce(exclusion.actual_ends_at, exclusion.expected_ends_at, 'infinity'::timestamptz) >= production.record_date::timestamptz
        where production.id = production_record_value and production.farm_id = target_farm_id
      ) into contains_excluded_value;
    end if;
    insert into public.dairy_batch_milk_inputs(farm_id, batch_id, source_kind, tank_id, delivery_id, production_record_id, source_reference, liters, contains_excluded_milk, collected_at, created_by)
    values(target_farm_id, batch_id, source_kind_value, nullif(input_row->>'tankId', '')::uuid, nullif(input_row->>'deliveryId', '')::uuid, production_record_value, nullif(trim(input_row->>'sourceReference'), ''), (input_row->>'liters')::numeric, contains_excluded_value, nullif(input_row->>'collectedAt', '')::timestamptz, auth.uid());
  end loop;
  for ingredient_row in select value from jsonb_array_elements(coalesce(ingredients_input, '[]'::jsonb)) loop
    insert into public.dairy_batch_ingredients(farm_id, batch_id, ingredient_name, supplier_lot, quantity, unit, created_by)
    values(target_farm_id, batch_id, trim(ingredient_row->>'name'), nullif(trim(ingredient_row->>'supplierLot'), ''), (ingredient_row->>'quantity')::numeric, ingredient_row->>'unit', auth.uid());
  end loop;
  for output_row in select value from jsonb_array_elements(outputs_input) loop
    if not exists (
      select 1 from public.dairy_products
      where id = nullif(output_row->>'productId', '')::uuid and farm_id = target_farm_id and active
    ) then raise exception 'dairy_batch_output_product_invalid'; end if;
    if not exists (
      select 1 from public.dairy_products
      where id = nullif(output_row->>'productId', '')::uuid and farm_id = target_farm_id
        and base_unit = output_row->>'unit'
    ) then raise exception 'dairy_batch_output_unit_mismatch'; end if;
    insert into public.dairy_batch_outputs(farm_id, batch_id, product_id, lot_code, quantity, unit, destination, best_before_date, created_by)
    values(target_farm_id, batch_id, nullif(output_row->>'productId', '')::uuid, trim(output_row->>'lotCode'), (output_row->>'quantity')::numeric, output_row->>'unit', coalesce(output_row->>'destination', 'stock'), nullif(output_row->>'bestBeforeDate', '')::date, auth.uid());
  end loop;
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', 'dairy_batch.draft_created', 'dairy_batch', batch_id, jsonb_build_object('inputCount', jsonb_array_length(milk_inputs_input), 'outputCount', jsonb_array_length(outputs_input)));
  return batch_id;
end;
$$;
revoke execute on function public.create_dairy_batch_draft(uuid, uuid, text, timestamptz, text, jsonb, jsonb, jsonb) from public;
grant execute on function public.create_dairy_batch_draft(uuid, uuid, text, timestamptz, text, jsonb, jsonb, jsonb) to authenticated;

create function public.complete_dairy_batch(target_farm_id uuid, target_batch_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare batch_row public.dairy_batches%rowtype; output_row public.dairy_batch_outputs%rowtype;
begin
  if not public.can_edit_farm(target_farm_id) then raise exception 'farm_permission_denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target_farm_id::text || target_batch_id::text, 0));
  select * into batch_row from public.dairy_batches where id = target_batch_id and farm_id = target_farm_id for update;
  if batch_row.id is null then raise exception 'dairy_batch_not_found'; end if;
  if batch_row.status not in ('draft', 'in_progress') then raise exception 'dairy_batch_not_completable'; end if;
  if not exists (select 1 from public.dairy_batch_milk_inputs where batch_id = target_batch_id and farm_id = target_farm_id) then raise exception 'dairy_batch_milk_input_required'; end if;
  if exists (select 1 from public.dairy_batch_milk_inputs where batch_id = target_batch_id and farm_id = target_farm_id and contains_excluded_milk) then raise exception 'dairy_batch_excluded_milk_prohibited'; end if;
  if exists (
    select 1
    from public.dairy_batch_milk_inputs milk_input
    join public.milk_production_records production
      on production.id = milk_input.production_record_id and production.farm_id = milk_input.farm_id
    join public.milk_exclusion_periods exclusion
      on exclusion.farm_id = production.farm_id
     and exclusion.animal_id = production.animal_id
     and exclusion.status <> 'cancelled'
     and exclusion.starts_at < production.record_date::timestamptz + interval '1 day'
     and coalesce(exclusion.actual_ends_at, exclusion.expected_ends_at, 'infinity'::timestamptz) >= production.record_date::timestamptz
    where milk_input.batch_id = target_batch_id and milk_input.farm_id = target_farm_id
  ) then raise exception 'dairy_batch_excluded_milk_prohibited'; end if;
  if not exists (select 1 from public.dairy_batch_outputs where batch_id = target_batch_id and farm_id = target_farm_id) then raise exception 'dairy_batch_output_required'; end if;
  update public.dairy_batches set status = 'completed', completed_at = now(), confirmed_at = now(), confirmed_by = auth.uid(), updated_by = auth.uid() where id = target_batch_id and farm_id = target_farm_id;
  for output_row in select * from public.dairy_batch_outputs where batch_id = target_batch_id and farm_id = target_farm_id loop
    insert into public.dairy_inventory_movements(farm_id, product_id, batch_id, output_id, movement_type, quantity, unit, occurred_at, created_by)
    values (target_farm_id, output_row.product_id, target_batch_id, output_row.id, 'production', output_row.quantity, output_row.unit, now(), auth.uid());
  end loop;
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', 'dairy_batch.completed', 'dairy_batch', target_batch_id, jsonb_build_object('completedAt', now()));
  return target_batch_id;
end;
$$;
revoke execute on function public.complete_dairy_batch(uuid, uuid) from public;
grant execute on function public.complete_dairy_batch(uuid, uuid) to authenticated;

create function public.withdraw_dairy_batch(target_farm_id uuid, target_batch_id uuid, withdrawal_reason_input text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  batch_row public.dairy_batches%rowtype;
  output_row public.dairy_batch_outputs%rowtype;
  remaining_stock numeric;
begin
  if not public.can_edit_farm(target_farm_id) then raise exception 'farm_permission_denied'; end if;
  if withdrawal_reason_input is null or length(trim(withdrawal_reason_input)) = 0 then raise exception 'dairy_batch_withdrawal_reason_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target_farm_id::text || target_batch_id::text, 0));
  select * into batch_row from public.dairy_batches where id = target_batch_id and farm_id = target_farm_id for update;
  if batch_row.id is null then raise exception 'dairy_batch_not_found'; end if;
  if batch_row.status <> 'completed' then raise exception 'dairy_batch_not_withdrawable'; end if;
  for output_row in select * from public.dairy_batch_outputs where batch_id = target_batch_id and farm_id = target_farm_id loop
    select coalesce(sum(case when movement_type in ('production', 'adjustment_in', 'return') then quantity else -quantity end), 0)
      into remaining_stock
      from public.dairy_inventory_movements
      where farm_id = target_farm_id and output_id = output_row.id;
    if remaining_stock > 0 then
      insert into public.dairy_inventory_movements(farm_id, product_id, batch_id, output_id, movement_type, quantity, unit, occurred_at, destination, adjustment_reason, created_by)
      values(target_farm_id, output_row.product_id, target_batch_id, output_row.id, 'withdrawal', remaining_stock, output_row.unit, now(), 'withdrawn', trim(withdrawal_reason_input), auth.uid());
    end if;
  end loop;
  update public.dairy_batches set status = 'withdrawn', withdrawal_reason = trim(withdrawal_reason_input), updated_by = auth.uid() where id = target_batch_id and farm_id = target_farm_id;
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', 'dairy_batch.withdrawn', 'dairy_batch', target_batch_id, jsonb_build_object('reason', trim(withdrawal_reason_input)));
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', 'dairy_inventory.batch_withdrawn', 'dairy_batch', target_batch_id, jsonb_build_object('reason', trim(withdrawal_reason_input)));
  return target_batch_id;
end;
$$;
revoke execute on function public.withdraw_dairy_batch(uuid, uuid, text) from public;
grant execute on function public.withdraw_dairy_batch(uuid, uuid, text) to authenticated;

create function public.create_dairy_inventory_movement(
  target_farm_id uuid, target_product_id uuid, movement_type_input text,
  quantity_input numeric, unit_input text, occurred_at_input timestamptz,
  destination_input text default null, adjustment_reason_input text default null,
  allows_negative_stock_input boolean default false,
  target_batch_id uuid default null, target_output_id uuid default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  current_stock numeric;
  movement_id uuid := gen_random_uuid();
  is_out boolean;
  resolved_product_id uuid := target_product_id;
  resolved_batch_id uuid := target_batch_id;
  resolved_unit text;
  resolved_batch_status text;
begin
  if not public.can_edit_farm(target_farm_id) then raise exception 'farm_permission_denied'; end if;
  if quantity_input <= 0 then raise exception 'dairy_inventory_quantity_invalid'; end if;
  if movement_type_input not in ('sale', 'own_use', 'sample', 'loss', 'discard', 'adjustment_in', 'adjustment_out', 'return') then raise exception 'dairy_inventory_movement_type_invalid'; end if;
  if target_output_id is null then raise exception 'dairy_inventory_output_required'; end if;
  select batch_output.product_id, batch_output.batch_id, batch_output.unit, batch.status
    into resolved_product_id, resolved_batch_id, resolved_unit, resolved_batch_status
    from public.dairy_batch_outputs batch_output
    join public.dairy_batches batch on batch.id = batch_output.batch_id and batch.farm_id = batch_output.farm_id
    where batch_output.id = target_output_id and batch_output.farm_id = target_farm_id;
  if not found then raise exception 'dairy_inventory_output_not_found'; end if;
  if target_product_id is not null and target_product_id <> resolved_product_id then raise exception 'dairy_inventory_product_mismatch'; end if;
  if target_batch_id is not null and target_batch_id <> resolved_batch_id then raise exception 'dairy_inventory_batch_mismatch'; end if;
  if resolved_batch_status <> 'completed' then raise exception 'dairy_inventory_batch_not_available'; end if;
  if unit_input <> resolved_unit then raise exception 'dairy_inventory_unit_mismatch'; end if;
  if movement_type_input = 'sale' and (destination_input is null or length(trim(destination_input)) = 0) then raise exception 'dairy_inventory_sale_destination_required'; end if;
  if movement_type_input in ('adjustment_in', 'adjustment_out') and (adjustment_reason_input is null or length(trim(adjustment_reason_input)) = 0) then raise exception 'dairy_inventory_adjustment_reason_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target_farm_id::text || target_output_id::text, 0));
  select coalesce(sum(case when movement_type in ('production', 'adjustment_in', 'return') then quantity else -quantity end), 0)
  into current_stock from public.dairy_inventory_movements where farm_id = target_farm_id and output_id = target_output_id;
  is_out := movement_type_input in ('sale', 'own_use', 'sample', 'loss', 'discard', 'adjustment_out');
  if is_out and current_stock < quantity_input and not allows_negative_stock_input then raise exception 'dairy_inventory_insufficient_stock'; end if;
  if is_out and current_stock < quantity_input and (adjustment_reason_input is null or length(trim(adjustment_reason_input)) = 0) then raise exception 'dairy_inventory_adjustment_reason_required'; end if;
  insert into public.dairy_inventory_movements(id, farm_id, product_id, batch_id, output_id, movement_type, quantity, unit, occurred_at, destination, adjustment_reason, allows_negative_stock, created_by)
  values(movement_id, target_farm_id, resolved_product_id, resolved_batch_id, target_output_id, movement_type_input, quantity_input, unit_input, occurred_at_input, nullif(trim(destination_input), ''), nullif(trim(adjustment_reason_input), ''), allows_negative_stock_input, auth.uid());
  insert into public.audit_events(farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values(target_farm_id, auth.uid(), 'user', 'dairy_inventory.movement_created', 'dairy_inventory_movement', movement_id, jsonb_build_object('batchId', resolved_batch_id, 'outputId', target_output_id, 'movementType', movement_type_input, 'allowsNegativeStock', allows_negative_stock_input));
  return movement_id;
end;
$$;
revoke execute on function public.create_dairy_inventory_movement(uuid, uuid, text, numeric, text, timestamptz, text, text, boolean, uuid, uuid) from public;
grant execute on function public.create_dairy_inventory_movement(uuid, uuid, text, numeric, text, timestamptz, text, text, boolean, uuid, uuid) to authenticated;

create function public.capture_dairy_cuaderno_entry()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  payload jsonb := to_jsonb(new);
  previous_payload jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  entry_type text;
  entry_time timestamptz;
  entry_description text;
  entry_quantity numeric;
  entry_animal_id uuid;
  entry_tank_id uuid;
  actor_id uuid;
begin
  if tg_table_name = 'milk_production_records' then
    if payload->>'status' <> 'confirmed' or previous_payload->>'status' = 'confirmed' then return new; end if;
    entry_type := 'milking'; entry_time := (payload->>'record_date')::date; entry_description := 'Producción de leche confirmada';
    entry_quantity := (payload->>'liters')::numeric; entry_animal_id := nullif(payload->>'animal_id', '')::uuid; entry_tank_id := nullif(payload->>'tank_id', '')::uuid;
  elsif tg_table_name = 'milk_samples' then
    if payload->>'status' <> 'confirmed' or previous_payload->>'status' = 'confirmed' then return new; end if;
    entry_type := 'quality_sample'; entry_time := (payload->>'sampled_at')::timestamptz; entry_description := 'Analítica de leche confirmada';
    entry_animal_id := nullif(payload->>'animal_id', '')::uuid; entry_tank_id := nullif(payload->>'tank_id', '')::uuid;
  elsif tg_table_name = 'milk_deliveries' then
    if payload->>'status' not in ('planned', 'collected') or previous_payload->>'status' in ('planned', 'collected') then return new; end if;
    entry_type := 'pickup'; entry_time := (payload->>'collected_at')::timestamptz; entry_description := 'Recogida de leche registrada'; entry_quantity := (payload->>'liters')::numeric;
  elsif tg_table_name = 'milk_exclusion_periods' then
    if payload->>'status' <> 'active' or previous_payload->>'status' = 'active' then return new; end if;
    entry_type := 'milk_separation'; entry_time := (payload->>'starts_at')::timestamptz; entry_description := coalesce(nullif(payload->>'reason', ''), 'Separación de leche registrada'); entry_animal_id := nullif(payload->>'animal_id', '')::uuid;
  elsif tg_table_name = 'udder_health_events' then
    if tg_op = 'UPDATE' then return new; end if;
    entry_type := 'udder_observation'; entry_time := (payload->>'occurred_at')::timestamptz; entry_description := payload->>'observations'; entry_animal_id := nullif(payload->>'animal_id', '')::uuid;
  elsif tg_table_name = 'dairy_batches' then
    if payload->>'status' <> 'completed' or previous_payload->>'status' = 'completed' then return new; end if;
    entry_type := 'processing'; entry_time := coalesce(nullif(payload->>'completed_at', '')::timestamptz, now()); entry_description := 'Elaboración de derivados completada';
    select coalesce(sum(liters), 0) into entry_quantity from public.dairy_batch_milk_inputs where farm_id = (payload->>'farm_id')::uuid and batch_id = (payload->>'id')::uuid;
  else
    return new;
  end if;

  actor_id := coalesce(nullif(payload->>'confirmed_by', '')::uuid, nullif(payload->>'updated_by', '')::uuid, nullif(payload->>'created_by', '')::uuid, auth.uid());
  insert into public.dairy_cuaderno_entries(
    farm_id, occurred_at, activity_type, animal_id, tank_id, quantity_liters,
    description, source_record_type, source_record_id, status, created_by, updated_by
  ) values (
    (payload->>'farm_id')::uuid, entry_time, entry_type, entry_animal_id, entry_tank_id,
    nullif(entry_quantity, 0), entry_description, tg_table_name, (payload->>'id')::uuid,
    'confirmed', actor_id, actor_id
  ) on conflict do nothing;
  return new;
end;
$$;

revoke execute on function public.capture_dairy_cuaderno_entry() from public;

create trigger capture_milk_production_cuaderno after insert or update of status on public.milk_production_records for each row execute function public.capture_dairy_cuaderno_entry();
create trigger capture_milk_sample_cuaderno after insert or update of status on public.milk_samples for each row execute function public.capture_dairy_cuaderno_entry();
create trigger capture_milk_delivery_cuaderno after insert or update of status on public.milk_deliveries for each row execute function public.capture_dairy_cuaderno_entry();
create trigger capture_milk_exclusion_cuaderno after insert or update of status on public.milk_exclusion_periods for each row execute function public.capture_dairy_cuaderno_entry();
create trigger capture_udder_observation_cuaderno after insert on public.udder_health_events for each row execute function public.capture_dairy_cuaderno_entry();
create trigger capture_dairy_batch_cuaderno after update of status on public.dairy_batches for each row execute function public.capture_dairy_cuaderno_entry();
