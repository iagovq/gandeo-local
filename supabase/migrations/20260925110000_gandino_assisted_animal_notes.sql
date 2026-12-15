alter table public.animal_note_versions
  drop constraint if exists animal_note_versions_source_check;

alter table public.animal_note_versions
  add constraint animal_note_versions_source_check
  check (source in ('manual', 'import', 'system', 'gandino'));
