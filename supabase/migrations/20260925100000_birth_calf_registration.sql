-- Complete the field birth flow: an actual animal row is created for every
-- calf, while its official ear tag may be filled in later.

alter table public.animals
  alter column ear_tag drop not null,
  drop constraint if exists animals_ear_tag_check;

alter table public.animals
  add constraint animals_ear_tag_check
    check (ear_tag is null or length(trim(ear_tag)) > 0);

drop index if exists public.animals_farm_ear_tag_active_key;
create unique index animals_farm_ear_tag_active_key
  on public.animals(farm_id, ear_tag)
  where deleted_at is null and ear_tag is not null;

alter table public.births
  add column delivery_difficulty text null,
  add column delivery_intervention text null,
  add column veterinarian_attended boolean null,
  add column birth_time time null,
  add column birth_place text null,
  add column sire_id uuid null,
  add column sire_name text null,
  add column sire_ear_tag_snapshot text null,
  add column sire_status text not null default 'unknown';

update public.births b
set sire_id = be.sire_id,
    sire_name = nullif(trim(be.sire_name), ''),
    sire_ear_tag_snapshot = coalesce(a.ear_tag, nullif(trim(be.sire_name), '')),
    sire_status = case when be.sire_id is not null or nullif(trim(be.sire_name), '') is not null then 'identified' else 'unknown' end
from public.breeding_events be
left join public.animals a on a.id = be.sire_id and a.farm_id = be.farm_id
where b.breeding_event_id = be.id and b.farm_id = be.farm_id;

alter table public.births
  add constraint births_delivery_difficulty_check
    check (delivery_difficulty is null or delivery_difficulty in ('unassisted', 'easy', 'difficult', 'unknown')),
  add constraint births_delivery_intervention_check
    check (delivery_intervention is null or delivery_intervention in ('none', 'assisted', 'cesarean', 'unknown')),
  add constraint births_sire_farm_fk
    foreign key (sire_id, farm_id) references public.animals(id, farm_id),
  add constraint births_sire_status_check
    check (
      (sire_status = 'unknown' and sire_id is null and sire_name is null)
      or (sire_status = 'identified' and (sire_id is not null or nullif(trim(sire_name), '') is not null))
    );

create index births_farm_sire_date_idx
  on public.births(farm_id, sire_id, birth_date desc)
  where sire_id is not null;

alter table public.birth_offspring
  add column outcome text not null default 'live',
  add column suckling_status text null;

alter table public.birth_offspring
  add constraint birth_offspring_outcome_check
    check (outcome in ('live', 'stillborn')),
  add constraint birth_offspring_suckling_status_check
    check (suckling_status is null or suckling_status in ('alone', 'needs_help', 'not_suckling', 'unknown')),
  add constraint birth_offspring_weight_check
    check (weight_kg is null or (weight_kg > 0 and weight_kg <= 200));

comment on column public.animals.ear_tag is
  'Official ear tag; null means the animal exists in the census but is awaiting tagging.';
comment on column public.births.delivery_difficulty is
  'Farmer-reported calving difficulty; it is not a veterinary diagnosis.';
comment on column public.births.veterinarian_attended is
  'Whether a veterinarian attended the calving; null is reserved for historical records with no value.';
comment on column public.birth_offspring.suckling_status is
  'Farmer-reported newborn suckling behavior, not a veterinary diagnosis.';

create or replace function public.create_birth_with_calves(
  p_farm_id uuid,
  p_mother_id uuid,
  p_birth_date date,
  p_birth_time time,
  p_birth_place text,
  p_delivery_difficulty text,
  p_delivery_intervention text,
  p_veterinarian_attended boolean,
  p_breeding_event_id uuid,
  p_sire_id uuid,
  p_sire_name text,
  p_sire_unknown boolean,
  p_assisted_by text,
  p_complications text,
  p_notes text,
  p_offspring jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  mother public.animals%rowtype;
  sire public.animals%rowtype;
  linked_breeding public.breeding_events%rowtype;
  birth_record public.births%rowtype;
  calf jsonb;
  calf_id uuid;
  calf_tag text;
  calf_sex text;
  calf_outcome text;
  calf_weight numeric;
  calf_suckling text;
  calf_name text;
  calf_notes text;
  calf_count integer := 0;
  live_count integer := 0;
  stillborn_count integer := 0;
  created_animal_ids uuid[] := '{}';
  saved_sire_id uuid := p_sire_id;
  saved_sire_name text := nullif(trim(p_sire_name), '');
  saved_sire_tag text;
  saved_sire_status text;
  legacy_delivery_type text;
begin
  if actor is null or not public.can_edit_farm(p_farm_id) then
    raise exception using message = 'farm_permission_denied';
  end if;
  if p_birth_date is null or p_birth_date > (now() at time zone 'Europe/Madrid')::date then
    raise exception using message = 'birth_date_invalid';
  end if;
  if p_delivery_difficulty is null or p_delivery_difficulty not in ('unassisted', 'easy', 'difficult', 'unknown') then
    raise exception using message = 'birth_difficulty_invalid';
  end if;
  if p_delivery_intervention is null or p_delivery_intervention not in ('none', 'assisted', 'cesarean', 'unknown') then
    raise exception using message = 'birth_intervention_invalid';
  end if;
  if p_veterinarian_attended is null then
    raise exception using message = 'birth_veterinarian_required';
  end if;
  if p_offspring is null
    or jsonb_typeof(p_offspring) <> 'array'
    or jsonb_array_length(p_offspring) < 1
    or jsonb_array_length(p_offspring) > 8 then
    raise exception using message = 'birth_calves_required';
  end if;

  select * into mother
  from public.animals
  where id = p_mother_id and farm_id = p_farm_id and deleted_at is null
  for share;
  if not found or mother.sex <> 'female' then
    raise exception using message = 'birth_mother_invalid';
  end if;

  if p_breeding_event_id is not null then
    select * into linked_breeding
    from public.breeding_events
    where id = p_breeding_event_id and farm_id = p_farm_id and female_id = p_mother_id;
    if not found then
      raise exception using message = 'birth_breeding_event_invalid';
    end if;
    if saved_sire_id is null then saved_sire_id := linked_breeding.sire_id; end if;
    if saved_sire_name is null then saved_sire_name := nullif(trim(linked_breeding.sire_name), ''); end if;
  end if;

  if saved_sire_id is not null and saved_sire_name is not null then
    raise exception using message = 'birth_sire_conflict';
  end if;
  if saved_sire_id is not null or saved_sire_name is not null then
    saved_sire_status := 'identified';
    if coalesce(p_sire_unknown, false) then
      raise exception using message = 'birth_sire_conflict';
    end if;
  elsif coalesce(p_sire_unknown, false) then
    saved_sire_status := 'unknown';
  else
    raise exception using message = 'birth_sire_required';
  end if;
  if saved_sire_id is not null then
    select * into sire
    from public.animals
    where id = saved_sire_id and farm_id = p_farm_id and deleted_at is null
    for share;
    if not found or sire.sex <> 'male' then
      raise exception using message = 'birth_sire_invalid';
    end if;
    saved_sire_tag := sire.ear_tag;
  else
    saved_sire_tag := saved_sire_name;
  end if;

  insert into public.births (
    farm_id, mother_id, breeding_event_id, birth_date, birth_time, birth_place,
    delivery_type, delivery_difficulty, delivery_intervention,
    veterinarian_attended, sire_id, sire_name, sire_ear_tag_snapshot,
    sire_status, assisted_by, complications, notes, created_by
  ) values (
    p_farm_id, p_mother_id, p_breeding_event_id, p_birth_date, p_birth_time,
    nullif(trim(p_birth_place), ''), 'normal', p_delivery_difficulty,
    p_delivery_intervention, p_veterinarian_attended, saved_sire_id,
    saved_sire_name, saved_sire_tag, saved_sire_status, nullif(trim(p_assisted_by), ''),
    nullif(trim(p_complications), ''), nullif(trim(p_notes), ''), actor
  ) returning * into birth_record;

  for calf in select value from jsonb_array_elements(p_offspring)
  loop
    calf_tag := nullif(upper(trim(calf->>'earTag')), '');
    calf_name := nullif(trim(calf->>'name'), '');
    calf_sex := coalesce(nullif(calf->>'sex', ''), 'unknown');
    calf_outcome := coalesce(nullif(calf->>'outcome', ''), 'live');
    calf_suckling := nullif(calf->>'sucklingStatus', '');
    calf_notes := nullif(trim(calf->>'notes'), '');
    calf_weight := nullif(calf->>'weightKg', '')::numeric;

    if calf_sex not in ('female', 'male', 'unknown') then
      raise exception using message = 'birth_calf_sex_invalid';
    end if;
    if calf_outcome not in ('live', 'stillborn') then
      raise exception using message = 'birth_calf_outcome_invalid';
    end if;
    if calf_suckling is not null and calf_suckling not in ('alone', 'needs_help', 'not_suckling', 'unknown') then
      raise exception using message = 'birth_calf_suckling_invalid';
    end if;
    if calf_weight is not null and (calf_weight <= 0 or calf_weight > 200) then
      raise exception using message = 'birth_calf_weight_invalid';
    end if;
    if calf_outcome = 'stillborn' and calf_suckling is not null and calf_suckling <> 'unknown' then
      raise exception using message = 'birth_calf_suckling_invalid';
    end if;

    insert into public.animals (
      farm_id, ear_tag, name, sex, birth_date, entry_date, status, origin,
      mother_ear_tag, father_ear_tag, created_by
    ) values (
      p_farm_id, calf_tag, calf_name, calf_sex, p_birth_date,
      case when calf_outcome = 'live' then p_birth_date else null end,
      case when calf_outcome = 'live' then 'active' else 'dead' end,
      'born', mother.ear_tag, saved_sire_tag, actor
    ) returning id into calf_id;

    insert into public.animal_events (animal_id, farm_id, type, event_date, notes, created_by)
    values (calf_id, p_farm_id, 'created', p_birth_date, calf_notes, actor);

    insert into public.birth_offspring (
      farm_id, birth_id, animal_id, birth_order, sex, weight_kg, vitality,
      notes, outcome, suckling_status, created_by
    ) values (
      p_farm_id, birth_record.id, calf_id, calf_count + 1, calf_sex, calf_weight,
      case when calf_outcome = 'stillborn' then 'dead' else null end,
      calf_notes, calf_outcome, calf_suckling, actor
    );

    created_animal_ids := array_append(created_animal_ids, calf_id);
    calf_count := calf_count + 1;
    if calf_outcome = 'live' then live_count := live_count + 1; else stillborn_count := stillborn_count + 1; end if;
  end loop;

  legacy_delivery_type := case
    when live_count = 0 then 'stillborn'
    when p_delivery_intervention = 'cesarean' then 'cesarean'
    when p_delivery_intervention = 'assisted' then 'assisted'
    else 'normal'
  end;

  update public.births
  set delivery_type = legacy_delivery_type
  where id = birth_record.id and farm_id = p_farm_id;

  insert into public.audit_events (farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (p_farm_id, actor, 'user', 'birth.created', 'birth', birth_record.id,
    jsonb_build_object('calfCount', calf_count, 'liveCalves', live_count, 'stillbornCalves', stillborn_count, 'motherId', p_mother_id, 'sireId', saved_sire_id));

  insert into public.audit_events (farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  select p_farm_id, actor, 'user', 'animal.created', 'animal', created.calf_id,
    jsonb_build_object('origin', 'born', 'earTagPending', (select ear_tag is null from public.animals where id = created.calf_id), 'birthId', birth_record.id)
  from unnest(created_animal_ids) as created(calf_id);

  return jsonb_build_object('birthId', birth_record.id, 'animalIds', to_jsonb(created_animal_ids), 'liveCalves', live_count, 'stillbornCalves', stillborn_count);
end;
$$;

revoke execute on function public.create_birth_with_calves(uuid, uuid, date, time, text, text, text, boolean, uuid, uuid, text, boolean, text, text, text, jsonb) from public;
grant execute on function public.create_birth_with_calves(uuid, uuid, date, time, text, text, text, boolean, uuid, uuid, text, boolean, text, text, text, jsonb) to authenticated;

create or replace function public.update_birth_with_calves(
  p_farm_id uuid,
  p_birth_id uuid,
  p_mother_id uuid,
  p_birth_date date,
  p_birth_time time,
  p_birth_place text,
  p_delivery_difficulty text,
  p_delivery_intervention text,
  p_veterinarian_attended boolean,
  p_breeding_event_id uuid,
  p_sire_id uuid,
  p_sire_name text,
  p_sire_unknown boolean,
  p_assisted_by text,
  p_complications text,
  p_notes text,
  p_offspring jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  mother public.animals%rowtype;
  sire public.animals%rowtype;
  linked_breeding public.breeding_events%rowtype;
  birth_record public.births%rowtype;
  existing_offspring public.birth_offspring%rowtype;
  existing_animal public.animals%rowtype;
  calf jsonb;
  calf_id uuid;
  input_animal_id uuid;
  calf_tag text;
  calf_sex text;
  calf_outcome text;
  previous_outcome text;
  calf_weight numeric;
  calf_suckling text;
  calf_name text;
  calf_notes text;
  calf_count integer := 0;
  live_count integer := 0;
  stillborn_count integer := 0;
  saved_sire_id uuid := p_sire_id;
  saved_sire_name text := nullif(trim(p_sire_name), '');
  saved_sire_tag text;
  saved_sire_status text;
  legacy_delivery_type text;
begin
  if actor is null or not public.can_edit_farm(p_farm_id) then
    raise exception using message = 'farm_permission_denied';
  end if;
  if p_birth_date is null or p_birth_date > (now() at time zone 'Europe/Madrid')::date then
    raise exception using message = 'birth_date_invalid';
  end if;
  if p_delivery_difficulty is null or p_delivery_difficulty not in ('unassisted', 'easy', 'difficult', 'unknown') then
    raise exception using message = 'birth_difficulty_invalid';
  end if;
  if p_delivery_intervention is null or p_delivery_intervention not in ('none', 'assisted', 'cesarean', 'unknown') then
    raise exception using message = 'birth_intervention_invalid';
  end if;
  if p_veterinarian_attended is null then
    raise exception using message = 'birth_veterinarian_required';
  end if;
  if p_offspring is null or jsonb_typeof(p_offspring) <> 'array' or jsonb_array_length(p_offspring) > 8 then
    raise exception using message = 'birth_calves_invalid';
  end if;

  select * into birth_record
  from public.births
  where id = p_birth_id and farm_id = p_farm_id
  for update;
  if not found then raise exception using message = 'birth_not_found'; end if;

  select * into mother
  from public.animals
  where id = p_mother_id and farm_id = p_farm_id and deleted_at is null
  for share;
  if not found or mother.sex <> 'female' then
    raise exception using message = 'birth_mother_invalid';
  end if;

  if p_breeding_event_id is not null then
    select * into linked_breeding
    from public.breeding_events
    where id = p_breeding_event_id and farm_id = p_farm_id and female_id = p_mother_id;
    if not found then raise exception using message = 'birth_breeding_event_invalid'; end if;
    if saved_sire_id is null then saved_sire_id := linked_breeding.sire_id; end if;
    if saved_sire_name is null then saved_sire_name := nullif(trim(linked_breeding.sire_name), ''); end if;
  end if;

  if saved_sire_id is not null and saved_sire_name is not null then
    raise exception using message = 'birth_sire_conflict';
  end if;
  if saved_sire_id is not null or saved_sire_name is not null then
    saved_sire_status := 'identified';
    if coalesce(p_sire_unknown, false) then raise exception using message = 'birth_sire_conflict'; end if;
  elsif coalesce(p_sire_unknown, false) then
    saved_sire_status := 'unknown';
  else
    raise exception using message = 'birth_sire_required';
  end if;
  if saved_sire_id is not null then
    select * into sire
    from public.animals
    where id = saved_sire_id and farm_id = p_farm_id and deleted_at is null
    for share;
    if not found or sire.sex <> 'male' then raise exception using message = 'birth_sire_invalid'; end if;
    saved_sire_tag := sire.ear_tag;
  else
    saved_sire_tag := saved_sire_name;
  end if;

  if (select count(*) from jsonb_array_elements(p_offspring) as items(item) where nullif(items.item->>'animalId', '') is not null)
    <> (select count(distinct items.item->>'animalId') from jsonb_array_elements(p_offspring) as items(item) where nullif(items.item->>'animalId', '') is not null)
    or (select count(*) from jsonb_array_elements(p_offspring) as items(item) where nullif(items.item->>'animalId', '') is not null)
    <> (select count(*) from public.birth_offspring where farm_id = p_farm_id and birth_id = p_birth_id) then
    raise exception using message = 'birth_calves_mismatch';
  end if;

  update public.births
  set mother_id = p_mother_id,
      breeding_event_id = p_breeding_event_id,
      birth_date = p_birth_date,
      birth_time = p_birth_time,
      birth_place = nullif(trim(p_birth_place), ''),
      delivery_difficulty = p_delivery_difficulty,
      delivery_intervention = p_delivery_intervention,
      veterinarian_attended = p_veterinarian_attended,
      sire_id = saved_sire_id,
      sire_name = saved_sire_name,
      sire_ear_tag_snapshot = saved_sire_tag,
      sire_status = saved_sire_status,
      assisted_by = nullif(trim(p_assisted_by), ''),
      complications = nullif(trim(p_complications), ''),
      notes = nullif(trim(p_notes), '')
  where id = p_birth_id and farm_id = p_farm_id;

  for calf in select value from jsonb_array_elements(p_offspring)
  loop
    input_animal_id := nullif(calf->>'animalId', '')::uuid;
    calf_tag := nullif(upper(trim(calf->>'earTag')), '');
    calf_name := nullif(trim(calf->>'name'), '');
    calf_sex := coalesce(nullif(calf->>'sex', ''), 'unknown');
    calf_outcome := coalesce(nullif(calf->>'outcome', ''), 'live');
    calf_suckling := nullif(calf->>'sucklingStatus', '');
    calf_notes := nullif(trim(calf->>'notes'), '');
    calf_weight := nullif(calf->>'weightKg', '')::numeric;

    if calf_sex not in ('female', 'male', 'unknown') then raise exception using message = 'birth_calf_sex_invalid'; end if;
    if calf_outcome not in ('live', 'stillborn') then raise exception using message = 'birth_calf_outcome_invalid'; end if;
    if calf_suckling is not null and calf_suckling not in ('alone', 'needs_help', 'not_suckling', 'unknown') then raise exception using message = 'birth_calf_suckling_invalid'; end if;
    if calf_weight is not null and (calf_weight <= 0 or calf_weight > 200) then raise exception using message = 'birth_calf_weight_invalid'; end if;
    if calf_outcome = 'stillborn' and calf_suckling is not null and calf_suckling <> 'unknown' then raise exception using message = 'birth_calf_suckling_invalid'; end if;

    if input_animal_id is not null then
      select * into existing_offspring
      from public.birth_offspring
      where farm_id = p_farm_id and birth_id = p_birth_id and animal_id = input_animal_id
      for update;
      if not found then raise exception using message = 'birth_calf_not_found'; end if;
      previous_outcome := existing_offspring.outcome;
      select * into existing_animal
      from public.animals
      where id = input_animal_id and farm_id = p_farm_id and deleted_at is null
      for update;
      if not found then raise exception using message = 'birth_calf_not_found'; end if;

      update public.animals
      set ear_tag = calf_tag,
          name = calf_name,
          sex = calf_sex,
          birth_date = p_birth_date,
          entry_date = case when calf_outcome = 'live' then p_birth_date else null end,
          status = case
            when calf_outcome = 'stillborn' then 'dead'
            when previous_outcome = 'stillborn' and existing_animal.status = 'dead' then 'active'
            else existing_animal.status
          end,
          mother_ear_tag = mother.ear_tag,
          father_ear_tag = saved_sire_tag
      where id = input_animal_id and farm_id = p_farm_id;

      update public.birth_offspring
      set birth_order = coalesce(nullif(calf->>'birthOrder', '')::integer, existing_offspring.birth_order),
          sex = calf_sex,
          weight_kg = calf_weight,
          vitality = case when calf_outcome = 'stillborn' then 'dead' else null end,
          notes = calf_notes,
          outcome = calf_outcome,
          suckling_status = calf_suckling
      where farm_id = p_farm_id and birth_id = p_birth_id and animal_id = input_animal_id;
      calf_id := input_animal_id;
    else
      insert into public.animals (
        farm_id, ear_tag, name, sex, birth_date, entry_date, status, origin,
        mother_ear_tag, father_ear_tag, created_by
      ) values (
        p_farm_id, calf_tag, calf_name, calf_sex, p_birth_date,
        case when calf_outcome = 'live' then p_birth_date else null end,
        case when calf_outcome = 'live' then 'active' else 'dead' end,
        'born', mother.ear_tag, saved_sire_tag, actor
      ) returning id into calf_id;
      insert into public.animal_events (animal_id, farm_id, type, event_date, notes, created_by)
      values (calf_id, p_farm_id, 'created', p_birth_date, calf_notes, actor);
      insert into public.birth_offspring (
        farm_id, birth_id, animal_id, birth_order, sex, weight_kg, vitality,
        notes, outcome, suckling_status, created_by
      ) values (
        p_farm_id, p_birth_id, calf_id, calf_count + 1, calf_sex, calf_weight,
        case when calf_outcome = 'stillborn' then 'dead' else null end,
        calf_notes, calf_outcome, calf_suckling, actor
      );
      insert into public.audit_events (farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
      values (p_farm_id, actor, 'user', 'animal.created', 'animal', calf_id,
        jsonb_build_object('origin', 'born', 'earTagPending', calf_tag is null, 'birthId', p_birth_id));
    end if;

    calf_count := calf_count + 1;
    if calf_outcome = 'live' then live_count := live_count + 1; else stillborn_count := stillborn_count + 1; end if;
  end loop;

  legacy_delivery_type := case
    when live_count = 0 then 'stillborn'
    when p_delivery_intervention = 'cesarean' then 'cesarean'
    when p_delivery_intervention = 'assisted' then 'assisted'
    else 'normal'
  end;
  update public.births set delivery_type = legacy_delivery_type where id = p_birth_id and farm_id = p_farm_id;
  insert into public.audit_events (farm_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
  values (p_farm_id, actor, 'user', 'birth.updated', 'birth', p_birth_id,
    jsonb_build_object('calfCount', calf_count, 'liveCalves', live_count, 'stillbornCalves', stillborn_count, 'motherId', p_mother_id, 'sireId', saved_sire_id));

  return jsonb_build_object('birthId', p_birth_id, 'calfCount', calf_count);
end;
$$;

revoke execute on function public.update_birth_with_calves(uuid, uuid, uuid, date, time, text, text, text, boolean, uuid, uuid, text, boolean, text, text, text, jsonb) from public;
grant execute on function public.update_birth_with_calves(uuid, uuid, uuid, date, time, text, text, text, boolean, uuid, uuid, text, boolean, text, text, text, jsonb) to authenticated;
