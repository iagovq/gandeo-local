-- Fase 4: alimentación heredada, histórico inmutable y líneas de detalle.

alter table public.feed_plan_lines
  alter column quantity_kg_per_day drop not null,
  add column if not exists frequency text not null default 'daily',
  add column if not exists quantity_scope text not null default 'animal',
  add column if not exists schedule text null;

alter table public.feed_plan_lines
  drop constraint if exists feed_plan_lines_quantity_check,
  add constraint feed_plan_lines_quantity_check
    check (quantity_kg_per_day is null or quantity_kg_per_day > 0),
  drop constraint if exists feed_plan_lines_frequency_check,
  add constraint feed_plan_lines_frequency_check
    check (frequency in ('daily', 'weekly', 'as_needed', 'one_off')),
  drop constraint if exists feed_plan_lines_scope_check,
  add constraint feed_plan_lines_scope_check
    check (quantity_scope in ('animal', 'lot', 'intake'));

alter table public.animal_feed_records
  add column if not exists product_name_snapshot text null;

update public.animal_feed_records as record
set product_name_snapshot = product.name
from public.feed_products as product
where record.feed_product_id = product.id
  and record.farm_id = product.farm_id
  and record.product_name_snapshot is null;

create table public.feed_plan_lot_assignments (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  feed_plan_id uuid not null,
  lot_id uuid not null,
  start_date date not null default current_date,
  end_date date null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feed_plan_lot_assignments_plan_farm_fk
    foreign key (feed_plan_id, farm_id)
    references public.feed_plans(id, farm_id) on delete cascade,
  constraint feed_plan_lot_assignments_lot_farm_fk
    foreign key (lot_id, farm_id)
    references public.lots(id, farm_id) on delete cascade,
  constraint feed_plan_lot_assignments_dates_check
    check (end_date is null or end_date >= start_date),
  constraint feed_plan_lot_assignments_unique
    unique (farm_id, feed_plan_id, lot_id, start_date)
);

create index feed_plan_lot_assignments_lot_date_idx
  on public.feed_plan_lot_assignments(farm_id, lot_id, start_date desc);

create index animal_feed_overrides_animal_date_idx
  on public.animal_feed_overrides(farm_id, animal_id, start_date desc);

create trigger feed_plan_lot_assignments_set_updated_at
before update on public.feed_plan_lot_assignments
for each row execute function public.set_updated_at();

alter table public.feed_plan_lot_assignments enable row level security;
grant select, insert, update, delete on public.feed_plan_lot_assignments to authenticated;

create policy feed_plan_lot_assignments_members_select
on public.feed_plan_lot_assignments for select to authenticated
using (public.is_farm_member(farm_id));

create policy feed_plan_lot_assignments_editors_insert
on public.feed_plan_lot_assignments for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy feed_plan_lot_assignments_editors_update
on public.feed_plan_lot_assignments for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy feed_plan_lot_assignments_admins_delete
on public.feed_plan_lot_assignments for delete to authenticated
using (public.is_farm_admin(farm_id));

revoke all on public.feed_plan_lot_assignments from anon;
