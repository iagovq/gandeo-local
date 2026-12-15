alter table public.dashboard_view_preferences
  drop constraint if exists dashboard_view_preferences_user_farm_view_key;

alter table public.dashboard_view_preferences
  add constraint dashboard_view_preferences_user_farm_view_key
  primary key (user_id, farm_id, view_id);
