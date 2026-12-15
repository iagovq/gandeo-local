alter table public.farms
  add column if not exists province_code text null,
  add column if not exists municipality_code text null,
  add column if not exists island_code text null;
