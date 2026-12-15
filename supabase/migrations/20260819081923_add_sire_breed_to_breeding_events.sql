alter table public.breeding_events
  add column if not exists sire_breed text null;
