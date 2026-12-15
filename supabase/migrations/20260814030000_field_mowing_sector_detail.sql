alter table public.field_mowing_details
  add column if not exists sector_id uuid null,
  add column if not exists area_hectares numeric(10,3) null,
  add column if not exists is_partial boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'field_mowing_details_sector_farm_fk') then
    alter table public.field_mowing_details
      add constraint field_mowing_details_sector_farm_fk
      foreign key (sector_id, farm_id)
      references public.pasture_sectors(id, farm_id) on delete set null;
  end if;
end $$;

alter table public.field_mowing_details drop constraint if exists field_mowing_details_area_check;
alter table public.field_mowing_details add constraint field_mowing_details_area_check check (area_hectares is null or area_hectares > 0);
create index if not exists field_mowing_details_farm_sector_idx on public.field_mowing_details(farm_id, sector_id, cut_date desc);
