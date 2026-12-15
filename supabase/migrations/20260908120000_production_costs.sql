-- ContaCarne-inspired production cost workspace.
-- Manual values remain explicitly classified as confirmed, estimated or incomplete;
-- confirmed expense movements are read separately by the application and are never
-- silently copied into this table.

create table if not exists public.production_cost_profiles (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  period_year integer not null,
  owner_count integer null,
  worker_count integer null,
  usable_agricultural_area_ha numeric(12,3) null,
  investment_amount_cents bigint null,
  production_animals integer null,
  production_lots integer null,
  live_weight_kg numeric(14,3) null,
  carcass_weight_kg numeric(14,3) null,
  input_quality text not null default 'incomplete',
  notes text null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint production_cost_profiles_year_check check (period_year between 2000 and 2200),
  constraint production_cost_profiles_owner_count_check check (owner_count is null or owner_count >= 0),
  constraint production_cost_profiles_worker_count_check check (worker_count is null or worker_count >= 0),
  constraint production_cost_profiles_area_check check (usable_agricultural_area_ha is null or usable_agricultural_area_ha >= 0),
  constraint production_cost_profiles_investment_check check (investment_amount_cents is null or investment_amount_cents >= 0),
  constraint production_cost_profiles_animals_check check (production_animals is null or production_animals >= 0),
  constraint production_cost_profiles_lots_check check (production_lots is null or production_lots >= 0),
  constraint production_cost_profiles_live_weight_check check (live_weight_kg is null or live_weight_kg >= 0),
  constraint production_cost_profiles_carcass_weight_check check (carcass_weight_kg is null or carcass_weight_kg >= 0),
  constraint production_cost_profiles_quality_check check (input_quality in ('confirmed', 'estimated', 'incomplete')),
  constraint production_cost_profiles_farm_year_key unique (farm_id, period_year)
);

create table if not exists public.production_cost_entries (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  period_year integer not null,
  category text not null,
  description text not null,
  amount_cents bigint not null,
  data_quality text not null default 'estimated',
  entry_date date null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint production_cost_entries_year_check check (period_year between 2000 and 2200),
  constraint production_cost_entries_category_check check (category in ('feed', 'health', 'labour', 'machinery', 'facilities', 'land', 'energy', 'finance', 'other')),
  constraint production_cost_entries_description_check check (length(trim(description)) between 1 and 180),
  constraint production_cost_entries_amount_check check (amount_cents > 0),
  constraint production_cost_entries_quality_check check (data_quality in ('confirmed', 'estimated', 'incomplete')),
  constraint production_cost_entries_id_farm_key unique (id, farm_id)
);

create index if not exists production_cost_profiles_farm_year_idx
  on public.production_cost_profiles(farm_id, period_year);

create index if not exists production_cost_entries_farm_year_category_idx
  on public.production_cost_entries(farm_id, period_year, category, entry_date desc);

drop trigger if exists production_cost_profiles_set_updated_at on public.production_cost_profiles;
create trigger production_cost_profiles_set_updated_at
before update on public.production_cost_profiles
for each row execute function public.set_updated_at();

drop trigger if exists production_cost_entries_set_updated_at on public.production_cost_entries;
create trigger production_cost_entries_set_updated_at
before update on public.production_cost_entries
for each row execute function public.set_updated_at();

alter table public.production_cost_profiles enable row level security;
alter table public.production_cost_entries enable row level security;

grant select, insert, update, delete on public.production_cost_profiles to authenticated;
grant select, insert, update, delete on public.production_cost_entries to authenticated;

drop policy if exists production_cost_profiles_select on public.production_cost_profiles;
create policy production_cost_profiles_select
on public.production_cost_profiles for select to authenticated
using (public.is_farm_member(farm_id));

drop policy if exists production_cost_profiles_insert on public.production_cost_profiles;
create policy production_cost_profiles_insert
on public.production_cost_profiles for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid() and updated_by = auth.uid());

drop policy if exists production_cost_profiles_update on public.production_cost_profiles;
create policy production_cost_profiles_update
on public.production_cost_profiles for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id) and updated_by = auth.uid());

drop policy if exists production_cost_profiles_delete on public.production_cost_profiles;
create policy production_cost_profiles_delete
on public.production_cost_profiles for delete to authenticated
using (public.is_farm_admin(farm_id));

drop policy if exists production_cost_entries_select on public.production_cost_entries;
create policy production_cost_entries_select
on public.production_cost_entries for select to authenticated
using (public.is_farm_member(farm_id));

drop policy if exists production_cost_entries_insert on public.production_cost_entries;
create policy production_cost_entries_insert
on public.production_cost_entries for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid() and updated_by = auth.uid());

drop policy if exists production_cost_entries_update on public.production_cost_entries;
create policy production_cost_entries_update
on public.production_cost_entries for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id) and updated_by = auth.uid());

drop policy if exists production_cost_entries_delete on public.production_cost_entries;
create policy production_cost_entries_delete
on public.production_cost_entries for delete to authenticated
using (public.is_farm_admin(farm_id));
