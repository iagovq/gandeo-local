-- Remove the retired legacy weather provider and keep Open-Meteo as the only active provider.

begin;

delete from public.weather_observations
where weather_source_id in (
  select id from public.weather_sources where source_kind = 'aemet'
);

delete from public.weather_sync_runs
where source_kind = 'aemet';

delete from public.weather_sources
where source_kind = 'aemet';

alter table public.weather_sources
  drop constraint if exists weather_sources_kind_check;

alter table public.weather_sources
  add constraint weather_sources_kind_check
  check (source_kind in ('open_meteo', 'station', 'manual'));

alter table public.weather_sync_runs
  drop constraint if exists weather_sync_runs_kind_check;

alter table public.weather_sync_runs
  add constraint weather_sync_runs_kind_check
  check (source_kind in ('open_meteo', 'station'));

commit;
