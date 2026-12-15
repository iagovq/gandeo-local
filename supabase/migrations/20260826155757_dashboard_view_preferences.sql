create table public.dashboard_view_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  view_id text not null,
  module_order text[] not null,
  hidden_modules text[] not null default array[]::text[],
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dashboard_view_preferences_user_farm_view_key primary key (user_id, farm_id, view_id),
  constraint dashboard_view_preferences_view_id_check check (view_id in ('overview', 'animals', 'economy', 'tools')),
  constraint dashboard_view_preferences_schema_version_check check (schema_version > 0),
  constraint dashboard_view_preferences_module_order_check check (cardinality(module_order) > 0)
);

create index dashboard_view_preferences_farm_user_view_idx
  on public.dashboard_view_preferences (farm_id, user_id, view_id);

create trigger dashboard_view_preferences_set_updated_at
before update on public.dashboard_view_preferences
for each row execute function public.set_updated_at();

alter table public.dashboard_view_preferences enable row level security;

grant select, insert, update, delete on public.dashboard_view_preferences to authenticated;

create policy "Users can view their own dashboard view preferences"
on public.dashboard_view_preferences
for select to authenticated
using ((select auth.uid()) = user_id and (select public.is_farm_member(farm_id)));

create policy "Users can create their own dashboard view preferences"
on public.dashboard_view_preferences
for insert to authenticated
with check ((select auth.uid()) = user_id and (select public.is_farm_member(farm_id)));

create policy "Users can update their own dashboard view preferences"
on public.dashboard_view_preferences
for update to authenticated
using ((select auth.uid()) = user_id and (select public.is_farm_member(farm_id)))
with check ((select auth.uid()) = user_id and (select public.is_farm_member(farm_id)));

create policy "Users can delete their own dashboard view preferences"
on public.dashboard_view_preferences
for delete to authenticated
using ((select auth.uid()) = user_id and (select public.is_farm_member(farm_id)));
