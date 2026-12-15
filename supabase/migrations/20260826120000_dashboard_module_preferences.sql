create table public.dashboard_module_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  module_order text[] not null default array['home', 'animals', 'economy', 'tools']::text[],
  hidden_modules text[] not null default array[]::text[],
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dashboard_module_preferences_user_farm_key unique (user_id, farm_id),
  constraint dashboard_module_preferences_schema_version_check check (schema_version > 0),
  constraint dashboard_module_preferences_module_order_check check (cardinality(module_order) > 0)
);

create index dashboard_module_preferences_farm_user_idx
  on public.dashboard_module_preferences (farm_id, user_id);

create trigger dashboard_module_preferences_set_updated_at
before update on public.dashboard_module_preferences
for each row execute function public.set_updated_at();

alter table public.dashboard_module_preferences enable row level security;

grant select, insert, update, delete on public.dashboard_module_preferences to authenticated;

create policy "Users can view their own dashboard module preferences"
on public.dashboard_module_preferences
for select to authenticated
using (user_id = auth.uid() and public.is_farm_member(farm_id));

create policy "Users can create their own dashboard module preferences"
on public.dashboard_module_preferences
for insert to authenticated
with check (user_id = auth.uid() and public.is_farm_member(farm_id));

create policy "Users can update their own dashboard module preferences"
on public.dashboard_module_preferences
for update to authenticated
using (user_id = auth.uid() and public.is_farm_member(farm_id))
with check (user_id = auth.uid() and public.is_farm_member(farm_id));

create policy "Users can delete their own dashboard module preferences"
on public.dashboard_module_preferences
for delete to authenticated
using (user_id = auth.uid() and public.is_farm_member(farm_id));
