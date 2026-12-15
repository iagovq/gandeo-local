alter table public.document_read_results
  drop constraint if exists document_read_results_provider_check;

alter table public.document_read_results
  add constraint document_read_results_provider_check
  check (provider in (
    'mistral-ocr',
    'local-pdf',
    'docx-parser',
    'xlsx-parser',
    'officeparser',
    'csv-parser',
    'manual'
  ));

alter table public.document_extractions
  add constraint document_extractions_id_farm_id_key unique (id, farm_id);

create table public.document_import_operations (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  document_id uuid not null,
  extraction_id uuid not null,
  action_id text not null,
  action_type text not null,
  source_fingerprint text not null,
  entity_type text not null,
  entity_id uuid null,
  status text not null default 'processing',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint document_import_operations_document_farm_fk
    foreign key (document_id, farm_id)
    references public.documents(id, farm_id)
    on delete cascade,
  constraint document_import_operations_extraction_farm_fk
    foreign key (extraction_id, farm_id)
    references public.document_extractions(id, farm_id)
    on delete cascade,
  constraint document_import_operations_action_type_check
    check (action_type in (
      'animal',
      'medication',
      'treatment',
      'weight',
      'lot',
      'lot_assignment'
    )),
  constraint document_import_operations_entity_type_check
    check (entity_type in (
      'animal',
      'medication',
      'treatment',
      'weight_record',
      'lot',
      'animal_lot_membership'
    )),
  constraint document_import_operations_status_check
    check (status in ('processing', 'confirmed')),
  constraint document_import_operations_extraction_action_key
    unique (extraction_id, action_id),
  constraint document_import_operations_farm_source_key
    unique (farm_id, source_fingerprint)
);

create index document_import_operations_farm_created_at_idx
  on public.document_import_operations(farm_id, created_at desc);

alter table public.document_import_operations enable row level security;

grant select, insert, update, delete on public.document_import_operations to authenticated;

create policy "Farm members can view document import operations"
on public.document_import_operations
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create document import operations"
on public.document_import_operations
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = (select auth.uid())
);

create policy "Farm editors can update document import operations"
on public.document_import_operations
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (
  public.can_edit_farm(farm_id)
  and created_by = (select auth.uid())
);

create policy "Farm editors can delete document import operations"
on public.document_import_operations
for delete
to authenticated
using (
  public.can_edit_farm(farm_id)
  and created_by = (select auth.uid())
);
