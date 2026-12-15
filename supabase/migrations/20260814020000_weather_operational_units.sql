-- Weather is resolved per operational unit so a farm with separated holdings
-- does not silently reuse the wrong nearest station.

alter table public.weather_sources
  add column if not exists operational_unit_id uuid null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'weather_sources_unit_farm_fk'
  ) then
    alter table public.weather_sources
      add constraint weather_sources_unit_farm_fk
      foreign key (operational_unit_id, farm_id)
      references public.operational_units(id, farm_id) on delete cascade;
  end if;
end $$;

create index if not exists weather_sources_farm_unit_idx
  on public.weather_sources(farm_id, operational_unit_id, enabled);

create unique index if not exists weather_sources_farm_unit_code_uidx
  on public.weather_sources(farm_id, operational_unit_id, source_kind, source_code);

alter table public.weather_sources alter column created_by drop not null;
alter table public.weather_observations alter column created_by drop not null;
alter table public.weather_sync_runs alter column created_by drop not null;
