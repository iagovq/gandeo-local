-- Open-Meteo provides coordinate-based rainfall estimates when AEMET is unavailable.

alter table public.weather_sources
  drop constraint if exists weather_sources_kind_check;

alter table public.weather_sources
  add constraint weather_sources_kind_check
  check (source_kind in ('aemet', 'open_meteo', 'station', 'manual'));

alter table public.weather_sync_runs
  drop constraint if exists weather_sync_runs_kind_check;

alter table public.weather_sync_runs
  add constraint weather_sync_runs_kind_check
  check (source_kind in ('aemet', 'open_meteo', 'station'));
