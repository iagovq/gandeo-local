create table public.documents (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  source_channel text not null default 'web',
  document_type text not null default 'unknown',
  status text not null default 'received',
  title text not null,
  notes text null,
  document_date date null,
  supplier_name text null,
  customer_name text null,
  invoice_number text null,
  total_amount numeric(12,2) null,
  currency text not null default 'EUR',
  ai_confidence numeric(4,3) null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_source_channel_check check (source_channel in ('web', 'telegram', 'email', 'api')),
  constraint documents_document_type_check check (document_type in (
    'unknown',
    'invoice_purchase',
    'invoice_sale',
    'delivery_note',
    'health_document',
    'prescription',
    'guide',
    'dib',
    'other'
  )),
  constraint documents_status_check check (status in (
    'received',
    'pending_review',
    'confirmed',
    'rejected',
    'error'
  )),
  constraint documents_ai_confidence_check check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 1)),
  constraint documents_id_farm_id_key unique (id, farm_id)
);

create table public.document_files (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  document_id uuid not null,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  bucket text not null default 'farm-documents',
  storage_path text not null,
  original_filename text not null,
  mime_type text null,
  size_bytes bigint null,
  created_at timestamptz not null default now(),
  constraint document_files_document_farm_fk
    foreign key (document_id, farm_id)
    references public.documents(id, farm_id)
    on delete cascade,
  constraint document_files_bucket_storage_path_key unique (bucket, storage_path)
);

create table public.document_extractions (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  document_id uuid not null,
  status text not null default 'draft',
  extraction_source text not null default 'manual',
  extracted_data jsonb not null default '{}'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  confidence numeric(4,3) null,
  created_by uuid not null references auth.users(id) on delete cascade,
  confirmed_by uuid null references auth.users(id) on delete set null,
  confirmed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint document_extractions_document_farm_fk
    foreign key (document_id, farm_id)
    references public.documents(id, farm_id)
    on delete cascade,
  constraint document_extractions_status_check check (status in ('draft', 'needs_review', 'confirmed', 'rejected')),
  constraint document_extractions_source_check check (extraction_source in ('manual', 'ai', 'import')),
  constraint document_extractions_confidence_check check (confidence is null or (confidence >= 0 and confidence <= 1))
);

create index documents_farm_id_created_at_idx on public.documents(farm_id, created_at desc);
create index documents_uploaded_by_idx on public.documents(uploaded_by);
create index document_files_document_id_idx on public.document_files(document_id);
create index document_files_farm_id_idx on public.document_files(farm_id);
create index document_extractions_document_id_idx on public.document_extractions(document_id);
create index document_extractions_farm_id_idx on public.document_extractions(farm_id);

create trigger documents_set_updated_at
before update on public.documents
for each row execute function public.set_updated_at();

create trigger document_extractions_set_updated_at
before update on public.document_extractions
for each row execute function public.set_updated_at();

alter table public.documents enable row level security;
alter table public.document_files enable row level security;
alter table public.document_extractions enable row level security;

grant select, insert, update, delete on public.documents to authenticated;
grant select, insert on public.document_files to authenticated;
grant select, insert, update on public.document_extractions to authenticated;

create function public.can_edit_farm(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farm_members
    where farm_id = target_farm_id
      and user_id = auth.uid()
      and role in ('owner', 'admin', 'member')
  );
$$;

revoke execute on function public.can_edit_farm(uuid) from public;
grant execute on function public.can_edit_farm(uuid) to authenticated;

create policy "Farm members can view documents"
on public.documents
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm members can create documents"
on public.documents
for insert
to authenticated
with check (
  public.is_farm_member(farm_id)
  and uploaded_by = auth.uid()
);

create policy "Farm editors can update documents"
on public.documents
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete documents"
on public.documents
for delete
to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm members can view document files"
on public.document_files
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm members can create document files"
on public.document_files
for insert
to authenticated
with check (
  public.is_farm_member(farm_id)
  and uploaded_by = auth.uid()
);

create policy "Farm members can view document extractions"
on public.document_extractions
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm members can create document extractions"
on public.document_extractions
for insert
to authenticated
with check (
  public.is_farm_member(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update document extractions"
on public.document_extractions
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'farm-documents',
  'farm-documents',
  false,
  10485760,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create function public.storage_farm_id(object_name text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
begin
  if object_name !~ '^farms/[0-9a-fA-F-]{36}/documents/[0-9a-fA-F-]{36}/' then
    return null;
  end if;

  return split_part(object_name, '/', 2)::uuid;
exception
  when others then
    return null;
end;
$$;

revoke execute on function public.storage_farm_id(text) from public;
grant execute on function public.storage_farm_id(text) to authenticated;

create policy "Farm members can read private document objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'farm-documents'
  and public.is_farm_member(public.storage_farm_id(name))
);

create policy "Farm members can upload private document objects"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'farm-documents'
  and public.is_farm_member(public.storage_farm_id(name))
  and owner = auth.uid()
);

create policy "Farm admins can update private document objects"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'farm-documents'
  and public.is_farm_admin(public.storage_farm_id(name))
)
with check (
  bucket_id = 'farm-documents'
  and public.is_farm_admin(public.storage_farm_id(name))
);

create policy "Farm admins can delete private document objects"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'farm-documents'
  and public.is_farm_admin(public.storage_farm_id(name))
);
