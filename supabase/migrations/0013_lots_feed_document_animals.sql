create table public.lots (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  purpose text not null default 'other',
  description text null,
  status text not null default 'active',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lots_id_farm_id_key unique (id, farm_id),
  constraint lots_farm_name_key unique (farm_id, name),
  constraint lots_name_check check (length(trim(name)) > 0),
  constraint lots_purpose_check check (purpose in ('fattening', 'breeding', 'sales', 'quarantine', 'other')),
  constraint lots_status_check check (status in ('active', 'archived'))
);

alter table public.animals
add column lot_id uuid null,
add constraint animals_lot_farm_fk
  foreign key (lot_id, farm_id)
  references public.lots(id, farm_id)
  on delete set null (lot_id);

create table public.document_animals (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint document_animals_document_farm_fk
    foreign key (document_id, farm_id)
    references public.documents(id, farm_id)
    on delete cascade,
  constraint document_animals_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint document_animals_unique unique (document_id, animal_id)
);

create table public.feed_products (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  supplier_name text null,
  unit text not null default 'kg',
  daily_consumption_kg numeric(10,2) null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feed_products_id_farm_id_key unique (id, farm_id),
  constraint feed_products_farm_name_key unique (farm_id, name),
  constraint feed_products_name_check check (length(trim(name)) > 0),
  constraint feed_products_unit_check check (unit = 'kg'),
  constraint feed_products_consumption_check check (
    daily_consumption_kg is null or daily_consumption_kg >= 0
  )
);

create table public.feed_stock_movements (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  product_id uuid not null,
  transaction_id uuid null,
  type text not null,
  quantity_kg numeric(12,2) not null,
  movement_date date not null default current_date,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feed_stock_movements_product_farm_fk
    foreign key (product_id, farm_id)
    references public.feed_products(id, farm_id)
    on delete cascade,
  constraint feed_stock_movements_transaction_farm_fk
    foreign key (transaction_id, farm_id)
    references public.transactions(id, farm_id)
    on delete set null (transaction_id),
  constraint feed_stock_movements_type_check check (type in ('in', 'out', 'adjustment')),
  constraint feed_stock_movements_quantity_check check (quantity_kg > 0)
);

create index lots_farm_status_idx on public.lots(farm_id, status, created_at desc);
create index animals_lot_idx on public.animals(lot_id) where lot_id is not null;
create index document_animals_farm_document_idx on public.document_animals(farm_id, document_id);
create index document_animals_animal_idx on public.document_animals(animal_id);
create index feed_products_farm_idx on public.feed_products(farm_id, created_at desc);
create index feed_stock_movements_farm_product_idx on public.feed_stock_movements(farm_id, product_id, movement_date desc);

create trigger lots_set_updated_at
before update on public.lots
for each row execute function public.set_updated_at();

create trigger feed_products_set_updated_at
before update on public.feed_products
for each row execute function public.set_updated_at();

create trigger feed_stock_movements_set_updated_at
before update on public.feed_stock_movements
for each row execute function public.set_updated_at();

alter table public.lots enable row level security;
alter table public.document_animals enable row level security;
alter table public.feed_products enable row level security;
alter table public.feed_stock_movements enable row level security;

grant select, insert, update, delete on public.lots to authenticated;
grant select, insert, update, delete on public.document_animals to authenticated;
grant select, insert, update, delete on public.feed_products to authenticated;
grant select, insert, update, delete on public.feed_stock_movements to authenticated;

create policy "Farm members can view lots"
on public.lots for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create lots"
on public.lots for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update lots"
on public.lots for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete lots"
on public.lots for delete to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm members can view document animals"
on public.document_animals for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create document animals"
on public.document_animals for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update document animals"
on public.document_animals for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete document animals"
on public.document_animals for delete to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm members can view feed products"
on public.feed_products for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create feed products"
on public.feed_products for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update feed products"
on public.feed_products for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete feed products"
on public.feed_products for delete to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm members can view feed movements"
on public.feed_stock_movements for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create feed movements"
on public.feed_stock_movements for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update feed movements"
on public.feed_stock_movements for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete feed movements"
on public.feed_stock_movements for delete to authenticated
using (public.is_farm_admin(farm_id));
