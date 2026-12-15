-- Add the direct parcel context to manual field activities.
-- The composite foreign key keeps the activity and parcel inside the same farm.

alter table public.field_activities
  add column if not exists pasture_id uuid null;

alter table public.grazing_occupations
  add column if not exists pasture_id uuid null;

alter table public.field_activities
  drop constraint if exists field_activities_pasture_farm_fk;

alter table public.field_activities
  add constraint field_activities_pasture_farm_fk
  foreign key (pasture_id, farm_id)
  references public.pastures(id, farm_id)
  on delete set null;

alter table public.grazing_occupations
  drop constraint if exists grazing_occupations_pasture_farm_fk;

alter table public.grazing_occupations
  add constraint grazing_occupations_pasture_farm_fk
  foreign key (pasture_id, farm_id)
  references public.pastures(id, farm_id)
  on delete set null;

create index if not exists field_activities_pasture_date_idx
  on public.field_activities(farm_id, pasture_id, completed_date desc, planned_date desc, created_at desc)
  where pasture_id is not null;

create index if not exists grazing_occupations_pasture_date_idx
  on public.grazing_occupations(farm_id, pasture_id, started_at desc, ended_at desc, created_at desc)
  where pasture_id is not null;
