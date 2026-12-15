alter table public.dashboard_view_preferences
  add column if not exists layout_items jsonb not null default '[]'::jsonb;

alter table public.dashboard_view_preferences
  drop constraint if exists dashboard_view_preferences_schema_version_check;

alter table public.dashboard_view_preferences
  add constraint dashboard_view_preferences_schema_version_check check (schema_version > 0);
