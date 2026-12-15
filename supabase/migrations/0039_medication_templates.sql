-- ============================================================
-- 0039: Medication starter templates
-- Catálogo base editable para Sanidad. No prescribe tratamientos.
-- ============================================================

create table public.medication_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active_ingredient text null,
  manufacturer text null,
  unit text not null default 'ml',
  category text not null,
  species text not null default 'bovine',
  cima_registration text null,
  source_url text null,
  notes text null,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_templates_name_key unique (name),
  constraint medication_templates_name_check check (length(trim(name)) > 0),
  constraint medication_templates_unit_check check (unit in ('ml', 'mg', 'g', 'dosis', 'kg', 'l', 'unidad')),
  constraint medication_templates_category_check check (category in ('antiparasitic', 'anti_inflammatory', 'antibiotic', 'vaccine', 'other')),
  constraint medication_templates_species_check check (species in ('bovine'))
);

create index medication_templates_species_sort_idx
on public.medication_templates(species, sort_order, name);

create trigger medication_templates_set_updated_at
before update on public.medication_templates
for each row execute function public.set_updated_at();

alter table public.medication_templates enable row level security;
grant select on public.medication_templates to authenticated;

create policy "Authenticated users can view medication templates"
  on public.medication_templates for select to authenticated
  using (true);

insert into public.medication_templates (
  name,
  active_ingredient,
  manufacturer,
  unit,
  category,
  cima_registration,
  source_url,
  notes,
  sort_order
) values
  (
    'IVOMEC INYECTABLE PARA VACUNO',
    'Ivermectina',
    'Boehringer Ingelheim Animal Health',
    'ml',
    'antiparasitic',
    '78 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Ivomec',
    'Plantilla AEMPS/CIMA Vet. Confirmar pauta y tiempos de espera en la ficha técnica vigente y con el veterinario.',
    10
  ),
  (
    'IVOMEC F 10 mg/ml + 100 mg/ml SOLUCION INYECTABLE',
    'Ivermectina; clorsulon',
    'Boehringer Ingelheim Animal Health España S.A.U.',
    'ml',
    'antiparasitic',
    '79 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Ivomec',
    'Plantilla AEMPS/CIMA Vet. Confirmar pauta y tiempos de espera en la ficha técnica vigente y con el veterinario.',
    20
  ),
  (
    'DECTOMAX 10 mg/ml SOLUCION INYECTABLE PARA BOVINO OVINO Y PORCINO',
    'Doramectina',
    null,
    'ml',
    'antiparasitic',
    '2640 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Dectomax',
    'Plantilla AEMPS/CIMA Vet. Confirmar pauta y tiempos de espera en la ficha técnica vigente y con el veterinario.',
    30
  ),
  (
    'METACAM 20 mg/ml SOLUCION INYECTABLE PARA BOVINO CERDOS Y CABALLOS',
    'Meloxicam',
    null,
    'ml',
    'anti_inflammatory',
    'EU/2/97/004/007',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Metacam%2020%20mg/ml',
    'Plantilla AEMPS/CIMA Vet. Confirmar indicación, pauta y tiempos de espera en la ficha técnica vigente y con el veterinario.',
    40
  ),
  (
    'FINADYNE 50 mg/ml SOLUCION INYECTABLE',
    'Flunixino meglumina',
    null,
    'ml',
    'anti_inflammatory',
    '2344 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Finadyne',
    'Plantilla AEMPS/CIMA Vet. Confirmar indicación, pauta y tiempos de espera en la ficha técnica vigente y con el veterinario.',
    50
  ),
  (
    'NUFLOR 300 mg/ml SOLUCION INYECTABLE PARA BOVINO Y OVINO',
    'Florfenicol',
    null,
    'ml',
    'antibiotic',
    '2706 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Nuflor',
    'Antibiótico sujeto a prescripción veterinaria. Plantilla AEMPS/CIMA Vet; confirmar uso, pauta y tiempos de espera antes de registrar el tratamiento.',
    60
  ),
  (
    'DRAXXIN PLUS 100 mg/ml + 120 mg/ml SOLUCION INYECTABLE PARA BOVINO',
    'Tulatromicina; ketoprofeno',
    null,
    'ml',
    'antibiotic',
    '3904 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Draxxin',
    'Antibiótico sujeto a prescripción veterinaria. Plantilla AEMPS/CIMA Vet; confirmar uso, pauta y tiempos de espera antes de registrar el tratamiento.',
    70
  ),
  (
    'TERRAMICINA LA 200 mg/ml SOLUCION INYECTABLE',
    'Oxitetraciclina dihidrato',
    null,
    'ml',
    'antibiotic',
    '2161 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Terramicina',
    'Antibiótico sujeto a prescripción veterinaria. Plantilla AEMPS/CIMA Vet; confirmar uso, pauta y tiempos de espera antes de registrar el tratamiento.',
    80
  ),
  (
    'NOROCLAV 140 mg/ml + 35 mg/ml SUSPENSION INYECTABLE',
    'Amoxicilina trihidrato; clavulanato potasio',
    null,
    'ml',
    'antibiotic',
    '1582 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Noroclav',
    'Antibiótico sujeto a prescripción veterinaria. Plantilla AEMPS/CIMA Vet; confirmar uso, pauta y tiempos de espera antes de registrar el tratamiento.',
    90
  ),
  (
    'BOVILIS BOVIPAST RSP SUSPENSIÓN INYECTABLE PARA BOVINO',
    'Mannheimia haemolytica; BRSV; PI3',
    null,
    'dosis',
    'vaccine',
    '1332 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Bovilis',
    'Vacuna. Plantilla AEMPS/CIMA Vet; confirmar programa sanitario y pauta con el veterinario.',
    100
  ),
  (
    'HIPRABOVIS BALANCE LIOFILIZADO Y SUSPENSION PARA PREPARACION DE SUSPENSION INYECTABLE PARA BOVINO',
    'PI3; BVDV; BRSV',
    null,
    'dosis',
    'vaccine',
    '1907 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Hiprabovis',
    'Vacuna. Plantilla AEMPS/CIMA Vet; confirmar programa sanitario y pauta con el veterinario.',
    110
  ),
  (
    'COVEXIN 10 SUSPENSION INYECTABLE PARA OVINO Y BOVINO',
    'Toxoides clostridiales',
    null,
    'dosis',
    'vaccine',
    '1587 ESP',
    'https://cimavet.aemps.es/cimavet/rest/medicamentos?especies=Bovino&nombre=Covexin',
    'Vacuna clostridial. Plantilla AEMPS/CIMA Vet; confirmar programa sanitario y pauta con el veterinario.',
    120
  )
on conflict (name) do update set
  active_ingredient = excluded.active_ingredient,
  manufacturer = excluded.manufacturer,
  unit = excluded.unit,
  category = excluded.category,
  cima_registration = excluded.cima_registration,
  source_url = excluded.source_url,
  notes = excluded.notes,
  sort_order = excluded.sort_order;
