-- Farm-scoped operational target for the pasture rest tracker.
-- This is a user-defined threshold, not an agronomic diagnosis.

create table if not exists public.pasture_rest_settings (
  farm_id uuid primary key references public.farms(id) on delete cascade,
  target_days smallint not null default 35,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pasture_rest_settings_target_days_check check (target_days between 16 and 120)
);

drop trigger if exists pasture_rest_settings_set_updated_at on public.pasture_rest_settings;
create trigger pasture_rest_settings_set_updated_at
before update on public.pasture_rest_settings
for each row execute function public.set_updated_at();

alter table public.pasture_rest_settings enable row level security;

grant select, insert, update on public.pasture_rest_settings to authenticated;

drop policy if exists pasture_rest_settings_select on public.pasture_rest_settings;
create policy pasture_rest_settings_select
on public.pasture_rest_settings for select to authenticated
using (public.is_farm_member(farm_id));

drop policy if exists pasture_rest_settings_insert on public.pasture_rest_settings;
create policy pasture_rest_settings_insert
on public.pasture_rest_settings for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid() and updated_by = auth.uid());

drop policy if exists pasture_rest_settings_update on public.pasture_rest_settings;
create policy pasture_rest_settings_update
on public.pasture_rest_settings for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id) and updated_by = auth.uid());
