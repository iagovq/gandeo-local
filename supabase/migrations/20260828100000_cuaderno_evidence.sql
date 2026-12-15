-- Fase 3 del cuaderno: vínculos reutilizables entre actividades y evidencias.
-- Los archivos siguen viviendo en Storage privado; esta tabla no copia originales.

-- Los documentos existentes usan /documents/ y las nuevas evidencias usan
-- /field-evidence/. Ambos deben seguir quedando dentro de la explotación.
create or replace function public.storage_farm_id(object_name text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
begin
  if object_name !~ '^farms/[0-9a-fA-F-]{36}/(documents|field-evidence)/' then
    if object_name ~ '^farms/[0-9a-fA-F-]{36}/animals/[0-9a-fA-F-]{36}/photos/' then
      return split_part(object_name, '/', 2)::uuid;
    end if;

    if object_name ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/' then
      return split_part(object_name, '/', 1)::uuid;
    end if;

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

create table public.field_activity_evidence (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  field_activity_id uuid not null,
  evidence_asset_id uuid not null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint field_activity_evidence_activity_farm_fk
    foreign key (field_activity_id, farm_id)
    references public.field_activities(id, farm_id) on delete cascade,
  constraint field_activity_evidence_asset_farm_fk
    foreign key (evidence_asset_id, farm_id)
    references public.evidence_assets(id, farm_id) on delete restrict,
  constraint field_activity_evidence_unique_link
    unique (field_activity_id, evidence_asset_id)
);

create index field_activity_evidence_activity_idx
  on public.field_activity_evidence(farm_id, field_activity_id, created_at desc);

alter table public.field_activity_evidence enable row level security;
grant select, insert on public.field_activity_evidence to authenticated;
grant delete on public.field_activity_evidence to authenticated;

create policy field_activity_evidence_members_select
  on public.field_activity_evidence for select to authenticated
  using (public.is_farm_member(farm_id));

create policy field_activity_evidence_editors_insert
  on public.field_activity_evidence for insert to authenticated
  with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy field_activity_evidence_admins_delete
  on public.field_activity_evidence for delete to authenticated
  using (public.is_farm_admin(farm_id));

revoke all on public.field_activity_evidence from anon;

create policy "Farm members can read field evidence objects"
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'farm-documents'
    and name ~ '^farms/[0-9a-fA-F-]{36}/field-evidence/'
    and public.is_farm_member(public.storage_farm_id(name))
  );
