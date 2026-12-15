alter table public.documents
  add column if not exists deleted_at timestamptz null,
  add column if not exists deleted_by uuid null references auth.users(id) on delete set null,
  add column if not exists purge_after timestamptz null;

create index if not exists documents_purge_after_idx
on public.documents(purge_after)
where deleted_at is not null and purge_after is not null;

drop policy if exists "Farm members can view documents" on public.documents;
create policy "Farm members can view active documents"
on public.documents
for select
to authenticated
using (
  public.is_farm_member(farm_id)
  and deleted_at is null
);

create policy "Farm editors can view document trash"
on public.documents
for select
to authenticated
using (
  public.can_edit_farm(farm_id)
  and deleted_at is not null
);

drop policy if exists "Farm members can view document files" on public.document_files;
create policy "Farm members can view active document files"
on public.document_files
for select
to authenticated
using (
  public.is_farm_member(farm_id)
  and exists (
    select 1 from public.documents d
    where d.id = public.document_files.document_id
      and d.farm_id = public.document_files.farm_id
      and d.deleted_at is null
  )
);

create policy "Farm editors can view trashed document files"
on public.document_files
for select
to authenticated
using (
  public.can_edit_farm(farm_id)
  and exists (
    select 1 from public.documents d
    where d.id = public.document_files.document_id
      and d.farm_id = public.document_files.farm_id
      and d.deleted_at is not null
  )
);

create or replace function public.storage_document_id(object_name text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
begin
  if object_name !~ '^farms/[0-9a-fA-F-]{36}/documents/[0-9a-fA-F-]{36}/' then
    return null;
  end if;
  return split_part(object_name, '/', 4)::uuid;
exception
  when others then
    return null;
end;
$$;

revoke execute on function public.storage_document_id(text) from public;
grant execute on function public.storage_document_id(text) to authenticated;

drop policy if exists "Farm members can read private document objects" on storage.objects;
create policy "Farm members can read active document objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'farm-documents'
  and public.is_farm_member(public.storage_farm_id(name))
  and exists (
    select 1 from public.documents d
    where d.id = public.storage_document_id(name)
      and d.farm_id = public.storage_farm_id(name)
      and d.deleted_at is null
  )
);

drop policy if exists "Farm editors can update documents" on public.documents;
create policy "Farm editors can update active documents"
on public.documents
for update
to authenticated
using (
  public.can_edit_farm(farm_id)
  and deleted_at is null
)
with check (
  public.can_edit_farm(farm_id)
  and deleted_at is null
);

create or replace function public.trash_document_for_current_user(target_document_id uuid)
returns public.documents
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.documents;
  target_farm_id uuid;
begin
  select d.farm_id
  into target_farm_id
  from public.documents d
  where d.id = target_document_id
    and d.deleted_at is null
  for update;

  if target_farm_id is null then
    raise exception 'document_trash_not_found';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'document_trash_permission_denied';
  end if;

  update public.documents d
  set deleted_at = now(),
      deleted_by = auth.uid(),
      purge_after = now() + interval '30 days'
  where d.id = target_document_id
    and d.deleted_at is null
  returning d.* into result;

  if not found then
    raise exception 'document_trash_not_found';
  end if;

  return result;
end;
$$;

create or replace function public.restore_document_for_current_user(target_document_id uuid)
returns public.documents
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.documents;
  target_farm_id uuid;
begin
  select d.farm_id
  into target_farm_id
  from public.documents d
  where d.id = target_document_id
    and d.deleted_at is not null
  for update;

  if target_farm_id is null then
    raise exception 'document_restore_not_found';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'document_restore_permission_denied';
  end if;

  if not exists (
    select 1
    from public.documents d
    where d.id = target_document_id
      and d.purge_after > now()
  ) then
    raise exception 'document_restore_expired';
  end if;

  update public.documents d
  set deleted_at = null,
      deleted_by = null,
      purge_after = null
  where d.id = target_document_id
    and d.deleted_at is not null
    and d.purge_after > now()
  returning d.* into result;

  if not found then
    raise exception 'document_restore_not_found';
  end if;

  return result;
end;
$$;

revoke execute on function public.trash_document_for_current_user(uuid) from public;
grant execute on function public.trash_document_for_current_user(uuid) to authenticated;
revoke execute on function public.restore_document_for_current_user(uuid) from public;
grant execute on function public.restore_document_for_current_user(uuid) to authenticated;
