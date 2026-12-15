-- Fase 2 del cuaderno de campo: registros manuales rápidos sobre la fuente
-- operativa existente. No crea una tabla paralela ni cambia la semántica de
-- los registros ya guardados.

alter table public.field_activities
  add column if not exists sector_id uuid null,
  add column if not exists lot_id uuid null,
  add column if not exists incident_category text null,
  add column if not exists priority text not null default 'medium',
  add column if not exists due_date date null;

alter table public.field_activities
  drop constraint if exists field_activities_type_check;

alter table public.field_activities
  add constraint field_activities_type_check check (
    activity_type in (
      'mowing', 'fertilization', 'seeding', 'fencing', 'irrigation',
      'inspection', 'other', 'grazing', 'sector_change', 'note', 'incident'
    )
  );

alter table public.field_activities
  drop constraint if exists field_activities_sector_farm_fk;

alter table public.field_activities
  add constraint field_activities_sector_farm_fk
  foreign key (sector_id, farm_id)
  references public.pasture_sectors(id, farm_id)
  on delete set null;

alter table public.field_activities
  drop constraint if exists field_activities_lot_farm_fk;

alter table public.field_activities
  add constraint field_activities_lot_farm_fk
  foreign key (lot_id, farm_id)
  references public.lots(id, farm_id)
  on delete set null;

alter table public.field_activities
  drop constraint if exists field_activities_incident_category_check;

alter table public.field_activities
  add constraint field_activities_incident_category_check check (
    incident_category is null
    or incident_category in ('broken_fence', 'no_water', 'animal_out', 'poor_ground', 'other')
  );

alter table public.field_activities
  drop constraint if exists field_activities_priority_check;

alter table public.field_activities
  add constraint field_activities_priority_check check (priority in ('low', 'medium', 'high', 'urgent'));

alter table public.field_activities
  drop constraint if exists field_activities_due_date_check;

alter table public.field_activities
  add constraint field_activities_due_date_check check (
    due_date is null or planned_date is null or due_date >= planned_date
  );

create index if not exists field_activities_farm_due_date_idx
  on public.field_activities(farm_id, due_date)
  where due_date is not null;

create index if not exists field_activities_farm_incident_idx
  on public.field_activities(farm_id, incident_category)
  where activity_type = 'incident';

create index if not exists alerts_field_activity_reference_idx
  on public.alerts(farm_id, reference_type, reference_id)
  where reference_type = 'field_activity';
