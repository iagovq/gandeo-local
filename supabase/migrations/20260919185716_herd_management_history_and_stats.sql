-- Manejo ganadero: grupos físicos compatibles, alimento trazable,
-- exposición reproductiva por periodos y preferencias de avisos.

alter table public.lots
  add column if not exists management_family text not null default 'other';

update public.lots
set management_family = case purpose
  when 'pasture' then 'location'
  when 'fattening' then 'location'
  when 'breeding' then 'location'
  when 'quarantine' then 'location'
  when 'sales' then 'commercial'
  else 'other'
end
where management_family = 'other';

alter table public.lots
  drop constraint if exists lots_management_family_check,
  add constraint lots_management_family_check
    check (management_family in ('location', 'commercial', 'other'));

create index if not exists lots_farm_management_family_idx
  on public.lots(farm_id, management_family, status);

alter table public.feed_products
  add column if not exists category text not null default 'other';

alter table public.feed_products
  drop constraint if exists feed_products_category_check,
  add constraint feed_products_category_check
    check (category in ('pasture', 'hay', 'grass_silage', 'corn_silage', 'concentrate', 'mineral', 'supplement', 'water', 'other'));

-- Backfill common existing names without pretending that an unclassified product
-- is definitely pasture or concentrate.
update public.feed_products
set category = case
  when lower(name) like '%silo%hierba%' or lower(name) like '%ensilado%hierba%' then 'grass_silage'
  when lower(name) like '%silo%maíz%' or lower(name) like '%silo%maiz%' or lower(name) like '%ensilado%maíz%' or lower(name) like '%ensilado%maiz%' then 'corn_silage'
  when lower(name) like '%pasto%' or lower(name) like '%pradera%' or lower(name) like '%hierba fresca%' then 'pasture'
  when lower(name) like '%heno%' or lower(name) like '%hierba seca%' or lower(name) like '%paja%' then 'hay'
  when lower(name) like '%pienso%' or lower(name) like '%concentrado%' or lower(name) like '%ración%' or lower(name) like '%racion%' then 'concentrate'
  when lower(name) like '%mineral%' or lower(name) like '%sal%' then 'mineral'
  else category
end
where category = 'other';

alter table public.feed_stock_movements
  add column if not exists unit_cost_eur numeric(12,6) null;

alter table public.feed_stock_movements
  drop constraint if exists feed_stock_movements_unit_cost_check,
  add constraint feed_stock_movements_unit_cost_check
    check (unit_cost_eur is null or unit_cost_eur >= 0);

create index if not exists feed_stock_movements_cost_idx
  on public.feed_stock_movements(farm_id, product_id, movement_date desc)
  where unit_cost_eur is not null;

create table public.lot_sire_exposures (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  lot_id uuid not null,
  sire_id uuid null,
  sire_name text null,
  start_date date not null,
  end_date date null,
  certainty text not null default 'observed',
  notes text null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lot_sire_exposures_lot_farm_fk
    foreign key (lot_id, farm_id)
    references public.lots(id, farm_id)
    on delete cascade,
  constraint lot_sire_exposures_sire_farm_fk
    foreign key (sire_id, farm_id)
    references public.animals(id, farm_id)
    on delete set null,
  constraint lot_sire_exposures_dates_check
    check (end_date is null or end_date >= start_date),
  constraint lot_sire_exposures_certainty_check
    check (certainty in ('observed', 'possible', 'unknown')),
  constraint lot_sire_exposures_sire_check
    check (sire_id is not null or nullif(trim(sire_name), '') is not null)
);

create index lot_sire_exposures_farm_lot_date_idx
  on public.lot_sire_exposures(farm_id, lot_id, start_date desc);
create index lot_sire_exposures_farm_sire_date_idx
  on public.lot_sire_exposures(farm_id, sire_id, start_date desc);

create trigger lot_sire_exposures_set_updated_at
before update on public.lot_sire_exposures
for each row execute function public.set_updated_at();

alter table public.lot_sire_exposures enable row level security;
grant select, insert, update, delete on public.lot_sire_exposures to authenticated;

create policy "Farm members can view lot sire exposures"
on public.lot_sire_exposures for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create lot sire exposures"
on public.lot_sire_exposures for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update lot sire exposures"
on public.lot_sire_exposures for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete lot sire exposures"
on public.lot_sire_exposures for delete to authenticated
using (public.is_farm_admin(farm_id));

create table public.management_alert_preferences (
  farm_id uuid primary key references public.farms(id) on delete cascade,
  enabled boolean not null default false,
  lot_changes boolean not null default true,
  incomplete_data boolean not null default true,
  annual_review boolean not null default true,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger management_alert_preferences_set_updated_at
before update on public.management_alert_preferences
for each row execute function public.set_updated_at();

alter table public.management_alert_preferences enable row level security;
grant select, insert, update, delete on public.management_alert_preferences to authenticated;

create policy "Farm members can view management alert preferences"
on public.management_alert_preferences for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create management alert preferences"
on public.management_alert_preferences for insert to authenticated
with check (public.can_edit_farm(farm_id) and created_by = auth.uid());

create policy "Farm editors can update management alert preferences"
on public.management_alert_preferences for update to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete management alert preferences"
on public.management_alert_preferences for delete to authenticated
using (public.is_farm_admin(farm_id));

create or replace function public.move_animals_between_lots(
  p_farm_id uuid,
  p_animal_ids uuid[],
  p_target_lot_id uuid,
  p_effective_date timestamptz default now()
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  target_family text;
  moved_count integer;
begin
  if not public.can_edit_farm(p_farm_id) then
    raise exception using message = 'farm_permission_denied';
  end if;

  if coalesce(array_length(p_animal_ids, 1), 0) = 0 then
    raise exception using message = 'animal_selection_required';
  end if;

  if (
    select count(*)
    from public.animals
    where farm_id = p_farm_id
      and id = any(p_animal_ids)
  ) <> array_length(p_animal_ids, 1) then
    raise exception using message = 'animal_not_found';
  end if;

  select management_family
    into target_family
  from public.lots
  where id = p_target_lot_id
    and farm_id = p_farm_id
    and status = 'active';

  if target_family is null then
    raise exception using message = 'lot_not_found';
  end if;

  if exists (
    select 1
    from public.animals
    where farm_id = p_farm_id
      and id = any(p_animal_ids)
      and status <> 'active'
  ) then
    raise exception using message = 'animal_not_active';
  end if;

  if exists (
    select 1
    from public.animal_lot_memberships membership
    join public.lots lot on lot.id = membership.lot_id and lot.farm_id = membership.farm_id
    where membership.farm_id = p_farm_id
      and membership.animal_id = any(p_animal_ids)
      and membership.left_at is null
      and lot.management_family = target_family
      and membership.joined_at > p_effective_date
  ) then
    raise exception using message = 'lot_move_date_before_membership';
  end if;

  if target_family <> 'other' then
    update public.animal_lot_memberships membership
    set left_at = p_effective_date
    from public.lots lot
    where membership.farm_id = p_farm_id
      and membership.animal_id = any(p_animal_ids)
      and membership.left_at is null
      and membership.lot_id <> p_target_lot_id
      and membership.lot_id = lot.id
      and lot.farm_id = p_farm_id
      and lot.management_family = target_family;
  end if;

  insert into public.animal_lot_memberships (farm_id, lot_id, animal_id, joined_at, created_by)
  select p_farm_id, p_target_lot_id, animal_id, p_effective_date, auth.uid()
  from unnest(p_animal_ids) as selected(animal_id)
  where not exists (
    select 1
    from public.animal_lot_memberships membership
    where membership.farm_id = p_farm_id
      and membership.lot_id = p_target_lot_id
      and membership.animal_id = selected.animal_id
      and membership.left_at is null
  );

  update public.animals
  set lot_id = p_target_lot_id
  where farm_id = p_farm_id
    and id = any(p_animal_ids);

  get diagnostics moved_count = row_count;
  return jsonb_build_object('moved_count', moved_count, 'effective_date', p_effective_date);
end;
$$;

grant execute on function public.move_animals_between_lots(uuid, uuid[], uuid, timestamptz) to authenticated;
