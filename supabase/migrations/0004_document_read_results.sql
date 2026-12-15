create table public.document_read_results (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  farm_id uuid not null references public.farms(id) on delete cascade,
  document_file_id uuid not null references public.document_files(id) on delete cascade,
  status text not null default 'completed',
  provider text not null,
  model text null,
  source_mime_type text null,
  extracted_text text null,
  extracted_markdown text null,
  pages_count integer null,
  confidence numeric(4,3) null,
  error_message text null,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint document_read_results_document_farm_fk
    foreign key (document_id, farm_id)
    references public.documents(id, farm_id)
    on delete cascade,
  constraint document_read_results_status_check check (status in ('processing', 'completed', 'failed')),
  constraint document_read_results_provider_check check (provider in ('mistral-ocr', 'local-pdf', 'docx-parser', 'manual')),
  constraint document_read_results_confidence_check check (confidence is null or (confidence >= 0 and confidence <= 1)),
  constraint document_read_results_pages_count_check check (pages_count is null or pages_count >= 0),
  constraint document_read_results_file_provider_model_key unique (document_file_id, provider, model)
);

create index document_read_results_document_id_idx on public.document_read_results(document_id);
create index document_read_results_farm_id_idx on public.document_read_results(farm_id);
create index document_read_results_file_id_idx on public.document_read_results(document_file_id);

alter table public.document_read_results enable row level security;

grant select, insert, update, delete on public.document_read_results to authenticated;

create policy "Farm members can view document read results"
on public.document_read_results
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm members can create document read results"
on public.document_read_results
for insert
to authenticated
with check (
  public.is_farm_member(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update document read results"
on public.document_read_results
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete document read results"
on public.document_read_results
for delete
to authenticated
using (public.is_farm_admin(farm_id));
