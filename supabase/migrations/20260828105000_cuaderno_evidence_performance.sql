-- Ajustes de rendimiento para la tabla de evidencias del cuaderno.
-- Los índices cubren las claves foráneas compuestas y el actor creador.
create index if not exists field_activity_evidence_activity_fk_idx
  on public.field_activity_evidence(field_activity_id, farm_id);

create index if not exists field_activity_evidence_asset_fk_idx
  on public.field_activity_evidence(evidence_asset_id, farm_id);

create index if not exists field_activity_evidence_created_by_idx
  on public.field_activity_evidence(created_by);

drop policy if exists field_activity_evidence_editors_insert on public.field_activity_evidence;

create policy field_activity_evidence_editors_insert
  on public.field_activity_evidence for insert to authenticated
  with check (
    (select public.can_edit_farm(farm_id))
    and created_by = (select auth.uid())
  );
