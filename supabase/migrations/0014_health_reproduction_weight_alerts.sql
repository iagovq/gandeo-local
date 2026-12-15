-- ============================================================
-- 0014: Health, Reproduction, Weight, Photos & Alerts
-- Módulos urgentes para piloto ganadero
-- ============================================================

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 1. MEDICATIONS (Catálogo de medicamentos de la granja)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.medications (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  active_ingredient text null,
  manufacturer text null,
  withdrawal_days_meat numeric(4,1) null,
  withdrawal_days_milk numeric(4,1) null,
  unit text not null default 'ml',
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medications_id_farm_id_key unique (id, farm_id),
  constraint medications_farm_name_key unique (farm_id, name),
  constraint medications_name_check check (length(trim(name)) > 0),
  constraint medications_unit_check check (unit in ('ml', 'mg', 'g', 'dosis', 'kg', 'l', 'unidad')),
  constraint medications_withdrawal_meat_check check (withdrawal_days_meat is null or withdrawal_days_meat >= 0),
  constraint medications_withdrawal_milk_check check (withdrawal_days_milk is null or withdrawal_days_milk >= 0)
);

create index medications_farm_name_idx on public.medications(farm_id, name);

create trigger medications_set_updated_at
before update on public.medications
for each row execute function public.set_updated_at();

alter table public.medications enable row level security;
grant select, insert, update, delete on public.medications to authenticated;

create policy "Farm members can view medications"
  on public.medications for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create medications"
  on public.medications for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update medications"
  on public.medications for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete medications"
  on public.medications for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 2. TREATMENTS (Tratamientos veterinarios por animal)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.treatments (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  medication_id uuid null,
  type text not null default 'treatment',
  description text not null,
  dosage text null,
  administered_by text null,
  treatment_date date not null default current_date,
  withdrawal_end_date date null,
  status text not null default 'completed',
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint treatments_id_farm_id_key unique (id, farm_id),
  constraint treatments_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint treatments_medication_farm_fk
    foreign key (medication_id, farm_id)
    references public.medications(id, farm_id)
    on delete set null,
  constraint treatments_type_check check (type in ('vaccination', 'treatment', 'deworming', 'surgery', 'other')),
  constraint treatments_status_check check (status in ('scheduled', 'completed', 'cancelled'))
);

create index treatments_farm_animal_date_idx on public.treatments(farm_id, animal_id, treatment_date desc);
create index treatments_farm_date_idx on public.treatments(farm_id, treatment_date desc);
create index treatments_farm_status_idx on public.treatments(farm_id, status);

create trigger treatments_set_updated_at
before update on public.treatments
for each row execute function public.set_updated_at();

alter table public.treatments enable row level security;
grant select, insert, update, delete on public.treatments to authenticated;

create policy "Farm members can view treatments"
  on public.treatments for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create treatments"
  on public.treatments for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update treatments"
  on public.treatments for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete treatments"
  on public.treatments for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 3. HEAT_DETECTIONS (Detección de celos)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.heat_detections (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  detection_date date not null default current_date,
  intensity text not null default 'moderate',
  method text null,
  notes text null,
  expected_heat_end date null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint heat_detections_id_farm_id_key unique (id, farm_id),
  constraint heat_detections_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint heat_detections_intensity_check check (intensity in ('weak', 'moderate', 'strong')),
  constraint heat_detections_method_check check (method is null or method in ('visual', 'teaser', 'sensor', 'other'))
);

create index heat_detections_farm_animal_idx on public.heat_detections(farm_id, animal_id, detection_date desc);

create trigger heat_detections_set_updated_at
before update on public.heat_detections
for each row execute function public.set_updated_at();

alter table public.heat_detections enable row level security;
grant select, insert, update, delete on public.heat_detections to authenticated;

create policy "Farm members can view heat detections"
  on public.heat_detections for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create heat detections"
  on public.heat_detections for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update heat detections"
  on public.heat_detections for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete heat detections"
  on public.heat_detections for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 4. BREEDING_EVENTS (Inseminaciones / montas)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.breeding_events (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  female_id uuid not null,
  method text not null,
  event_date date not null default current_date,
  sire_id uuid null,
  sire_name text null,
  semen_batch text null,
  technician text null,
  expected_birth_date date null,
  status text not null default 'pending',
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint breeding_events_id_farm_id_key unique (id, farm_id),
  constraint breeding_events_female_farm_fk
    foreign key (female_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint breeding_events_sire_farm_fk
    foreign key (sire_id, farm_id)
    references public.animals(id, farm_id)
    on delete set null,
  constraint breeding_events_method_check check (method in ('ai', 'natural', 'embryo_transfer', 'other')),
  constraint breeding_events_status_check check (status in ('pending', 'confirmed', 'failed', 'unknown'))
);

create index breeding_events_farm_female_idx on public.breeding_events(farm_id, female_id, event_date desc);
create index breeding_events_farm_status_idx on public.breeding_events(farm_id, status);

create trigger breeding_events_set_updated_at
before update on public.breeding_events
for each row execute function public.set_updated_at();

alter table public.breeding_events enable row level security;
grant select, insert, update, delete on public.breeding_events to authenticated;

create policy "Farm members can view breeding events"
  on public.breeding_events for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create breeding events"
  on public.breeding_events for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update breeding events"
  on public.breeding_events for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete breeding events"
  on public.breeding_events for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 5. PREGNANCY_CHECKS (Confirmaciones de gestación)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.pregnancy_checks (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  breeding_event_id uuid null,
  animal_id uuid not null,
  check_date date not null default current_date,
  method text null,
  result text not null,
  expected_birth_date date null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pregnancy_checks_id_farm_id_key unique (id, farm_id),
  constraint pregnancy_checks_breeding_farm_fk
    foreign key (breeding_event_id, farm_id)
    references public.breeding_events(id, farm_id)
    on delete set null,
  constraint pregnancy_checks_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint pregnancy_checks_result_check check (result in ('positive', 'negative', 'uncertain', 'recheck')),
  constraint pregnancy_checks_method_check check (method is null or method in ('palpation', 'ultrasound', 'blood', 'visual', 'other'))
);

create index pregnancy_checks_farm_animal_idx on public.pregnancy_checks(farm_id, animal_id, check_date desc);

create trigger pregnancy_checks_set_updated_at
before update on public.pregnancy_checks
for each row execute function public.set_updated_at();

alter table public.pregnancy_checks enable row level security;
grant select, insert, update, delete on public.pregnancy_checks to authenticated;

create policy "Farm members can view pregnancy checks"
  on public.pregnancy_checks for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create pregnancy checks"
  on public.pregnancy_checks for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update pregnancy checks"
  on public.pregnancy_checks for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete pregnancy checks"
  on public.pregnancy_checks for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 6. BIRTHS (Partos - vincula madre + crías)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.births (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  mother_id uuid not null,
  breeding_event_id uuid null,
  birth_date date not null default current_date,
  delivery_type text not null default 'normal',
  complications text null,
  assisted_by text null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint births_id_farm_id_key unique (id, farm_id),
  constraint births_mother_farm_fk
    foreign key (mother_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint births_breeding_farm_fk
    foreign key (breeding_event_id, farm_id)
    references public.breeding_events(id, farm_id)
    on delete set null,
  constraint births_delivery_type_check check (delivery_type in ('normal', 'assisted', 'cesarean', 'stillborn'))
);

create index births_farm_mother_idx on public.births(farm_id, mother_id, birth_date desc);
create index births_farm_date_idx on public.births(farm_id, birth_date desc);

create trigger births_set_updated_at
before update on public.births
for each row execute function public.set_updated_at();

alter table public.births enable row level security;
grant select, insert, update, delete on public.births to authenticated;

create policy "Farm members can view births"
  on public.births for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create births"
  on public.births for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update births"
  on public.births for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete births"
  on public.births for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 7. BIRTH_OFFSPRING (Vínculo entre parto y crías registradas)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.birth_offspring (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  birth_id uuid not null,
  animal_id uuid not null,
  birth_order integer null,
  sex text not null default 'unknown',
  weight_kg numeric(6,2) null,
  vitality text null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint birth_offspring_birth_farm_fk
    foreign key (birth_id, farm_id)
    references public.births(id, farm_id)
    on delete cascade,
  constraint birth_offspring_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint birth_offspring_sex_check check (sex in ('female', 'male', 'unknown')),
  constraint birth_offspring_vitality_check check (vitality is null or vitality in ('excellent', 'good', 'weak', 'dead'))
);

create index birth_offspring_birth_idx on public.birth_offspring(birth_id);

create trigger birth_offspring_set_updated_at
before update on public.birth_offspring
for each row execute function public.set_updated_at();

alter table public.birth_offspring enable row level security;
grant select, insert, update, delete on public.birth_offspring to authenticated;

create policy "Farm members can view birth offspring"
  on public.birth_offspring for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create birth offspring"
  on public.birth_offspring for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update birth offspring"
  on public.birth_offspring for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete birth offspring"
  on public.birth_offspring for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 8. WEIGHT_RECORDS (Registro histórico de pesadas)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.weight_records (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  weight_kg numeric(7,2) not null,
  weight_date date not null default current_date,
  source text not null default 'manual',
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint weight_records_id_farm_id_key unique (id, farm_id),
  constraint weight_records_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint weight_records_weight_check check (weight_kg > 0),
  constraint weight_records_source_check check (source in ('manual', 'scale', 'estimate'))
);

create index weight_records_farm_animal_date_idx on public.weight_records(farm_id, animal_id, weight_date desc);
create index weight_records_farm_date_idx on public.weight_records(farm_id, weight_date desc);

create trigger weight_records_set_updated_at
before update on public.weight_records
for each row execute function public.set_updated_at();

alter table public.weight_records enable row level security;
grant select, insert, update, delete on public.weight_records to authenticated;

create policy "Farm members can view weight records"
  on public.weight_records for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create weight records"
  on public.weight_records for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update weight records"
  on public.weight_records for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete weight records"
  on public.weight_records for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 9. ANIMAL_PHOTOS (Fotos por animal)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.animal_photos (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  storage_path text not null,
  original_filename text not null,
  mime_type text null,
  size_bytes bigint null,
  is_primary boolean not null default false,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint animal_photos_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade
);

create index animal_photos_animal_idx on public.animal_photos(animal_id);
create index animal_photos_farm_idx on public.animal_photos(farm_id);

-- Bucket para fotos de animales
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'animal-photos',
  'animal-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Política de almacenamiento para fotos
create policy "Farm members can read animal photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'animal-photos' and public.is_farm_member(public.storage_farm_id(name)));

create policy "Farm members can upload animal photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'animal-photos'
    and public.is_farm_member(public.storage_farm_id(name))
    and owner = auth.uid()
  );

create policy "Farm admins can delete animal photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'animal-photos' and public.is_farm_admin(public.storage_farm_id(name)));

alter table public.animal_photos enable row level security;
grant select, insert, update, delete on public.animal_photos to authenticated;

create policy "Farm members can view animal photos"
  on public.animal_photos for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create animal photos"
  on public.animal_photos for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update animal photos"
  on public.animal_photos for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete animal photos"
  on public.animal_photos for delete to authenticated
  using (public.is_farm_admin(farm_id));

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 10. ALERTS (Sistema de alertas y recordatorios)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  type text not null,
  category text not null,
  title text not null,
  description text null,
  reference_type text null,
  reference_id uuid null,
  due_date date null,
  resolved_at timestamptz null,
  resolved_by uuid null references auth.users(id) on delete set null,
  priority text not null default 'medium',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint alerts_type_check check (type in ('treatment', 'vaccination', 'birth', 'heat', 'weight', 'feed', 'document', 'custom')),
  constraint alerts_category_check check (category in ('health', 'reproduction', 'nutrition', 'administration', 'other')),
  constraint alerts_priority_check check (priority in ('low', 'medium', 'high', 'urgent'))
);

create index alerts_farm_unresolved_idx on public.alerts(farm_id, resolved_at) where resolved_at is null;
create index alerts_farm_due_date_idx on public.alerts(farm_id, due_date);
create index alerts_farm_type_idx on public.alerts(farm_id, type);

create trigger alerts_set_updated_at
before update on public.alerts
for each row execute function public.set_updated_at();

alter table public.alerts enable row level security;
grant select, insert, update, delete on public.alerts to authenticated;

create policy "Farm members can view alerts"
  on public.alerts for select to authenticated
  using (public.is_farm_member(farm_id));

create policy "Farm editors can create alerts"
  on public.alerts for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update alerts"
  on public.alerts for update to authenticated
  using (public.can_edit_farm(farm_id))
  with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete alerts"
  on public.alerts for delete to authenticated
  using (public.is_farm_admin(farm_id));
