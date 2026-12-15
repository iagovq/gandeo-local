alter table public.transactions
add constraint transactions_id_farm_id_key unique (id, farm_id);

create table public.transaction_animals (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null,
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  allocation_amount numeric(12,2) null,
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transaction_animals_transaction_farm_fk
    foreign key (transaction_id, farm_id)
    references public.transactions(id, farm_id)
    on delete cascade,
  constraint transaction_animals_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint transaction_animals_unique unique (transaction_id, animal_id),
  constraint transaction_animals_allocation_amount_check check (
    allocation_amount is null or allocation_amount > 0
  )
);

create index transaction_animals_farm_idx
on public.transaction_animals(farm_id, created_at desc);

create index transaction_animals_animal_idx
on public.transaction_animals(animal_id, created_at desc);

create trigger transaction_animals_set_updated_at
before update on public.transaction_animals
for each row execute function public.set_updated_at();

create function public.ensure_transaction_animal_refs_match_farm()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.transactions t
    where t.id = new.transaction_id
      and t.farm_id = new.farm_id
  ) then
    raise exception 'Transaction does not belong to farm';
  end if;

  if not exists (
    select 1
    from public.animals a
    where a.id = new.animal_id
      and a.farm_id = new.farm_id
  ) then
    raise exception 'Animal does not belong to farm';
  end if;

  return new;
end;
$$;

revoke execute on function public.ensure_transaction_animal_refs_match_farm() from public;

create trigger transaction_animals_refs_match_farm
before insert or update on public.transaction_animals
for each row execute function public.ensure_transaction_animal_refs_match_farm();

alter table public.transaction_animals enable row level security;

grant select, insert, update, delete on public.transaction_animals to authenticated;

create policy "Farm members can view transaction animals"
on public.transaction_animals
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create transaction animals"
on public.transaction_animals
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update transaction animals"
on public.transaction_animals
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete transaction animals"
on public.transaction_animals
for delete
to authenticated
using (public.is_farm_admin(farm_id));
