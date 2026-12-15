create index if not exists animals_farm_created_at_id_idx
  on public.animals (farm_id, created_at desc, id desc);

create index if not exists documents_farm_created_at_id_idx
  on public.documents (farm_id, created_at desc, id desc);
