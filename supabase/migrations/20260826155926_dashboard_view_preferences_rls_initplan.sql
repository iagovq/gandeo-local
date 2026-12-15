drop policy if exists "Users can view their own dashboard view preferences"
on public.dashboard_view_preferences;

drop policy if exists "Users can create their own dashboard view preferences"
on public.dashboard_view_preferences;

drop policy if exists "Users can update their own dashboard view preferences"
on public.dashboard_view_preferences;

drop policy if exists "Users can delete their own dashboard view preferences"
on public.dashboard_view_preferences;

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
