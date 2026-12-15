alter table public.farms
  add column deleted_at timestamptz null,
  add column deleted_by uuid null references auth.users(id) on delete set null,
  add column purge_after timestamptz null;

create index farms_purge_after_idx
on public.farms(purge_after)
where purge_after is not null;

alter table public.audit_events
  alter column farm_id drop not null,
  drop constraint audit_events_farm_id_fkey,
  add constraint audit_events_farm_id_fkey
    foreign key (farm_id) references public.farms(id) on delete set null;

create or replace function public.is_farm_member(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farm_members fm
    join public.farms f on f.id = fm.farm_id
    where fm.farm_id = target_farm_id
      and fm.user_id = auth.uid()
      and f.deleted_at is null
  );
$$;

create or replace function public.is_farm_admin(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farm_members fm
    join public.farms f on f.id = fm.farm_id
    where fm.farm_id = target_farm_id
      and fm.user_id = auth.uid()
      and fm.role in ('owner', 'admin')
      and f.deleted_at is null
  );
$$;

create or replace function public.is_farm_owner(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farm_members fm
    join public.farms f on f.id = fm.farm_id
    where fm.farm_id = target_farm_id
      and fm.user_id = auth.uid()
      and fm.role = 'owner'
      and f.deleted_at is null
  );
$$;

create or replace function public.can_edit_farm(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farm_members fm
    join public.farms f on f.id = fm.farm_id
    where fm.farm_id = target_farm_id
      and fm.user_id = auth.uid()
      and fm.role in ('owner', 'admin', 'member')
      and f.deleted_at is null
  );
$$;

create or replace function public.is_farm_creator(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farms f
    where f.id = target_farm_id
      and f.created_by = auth.uid()
      and f.deleted_at is null
  );
$$;

create function public.trash_farm_for_current_user(
  target_farm_id uuid,
  confirmation_name text
)
returns table (
  id uuid,
  name text,
  deleted_at timestamptz,
  purge_after timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  farm_record public.farms%rowtype;
  trash_time timestamptz := now();
begin
  if current_user_id is null then
    raise exception 'farm_trash_permission_denied';
  end if;

  select f.*
  into farm_record
  from public.farms f
  where f.id = target_farm_id
    and f.deleted_at is null
  for update;

  if not found then
    raise exception 'farm_trash_not_found';
  end if;

  if not exists (
    select 1
    from public.farm_members fm
    where fm.farm_id = target_farm_id
      and fm.user_id = current_user_id
      and fm.role = 'owner'
  ) then
    raise exception 'farm_trash_permission_denied';
  end if;

  if confirmation_name is distinct from farm_record.name then
    raise exception 'farm_trash_confirmation_mismatch';
  end if;

  if not exists (
    select 1
    from public.farm_members fm
    join public.farms f on f.id = fm.farm_id
    where fm.user_id = current_user_id
      and fm.role = 'owner'
      and fm.farm_id <> target_farm_id
      and f.deleted_at is null
  ) then
    raise exception 'farm_trash_last_active_farm';
  end if;

  update public.farms f
  set deleted_at = trash_time,
      deleted_by = current_user_id,
      purge_after = trash_time + interval '30 days'
  where f.id = target_farm_id;

  insert into public.audit_events (
    farm_id,
    actor_user_id,
    actor_type,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    target_farm_id,
    current_user_id,
    'user',
    'farm.trash',
    'farm',
    target_farm_id,
    jsonb_build_object(
      'farmName', farm_record.name,
      'deletedAt', trash_time,
      'purgeAfter', trash_time + interval '30 days'
    )
  );

  return query
  select f.id, f.name, f.deleted_at, f.purge_after
  from public.farms f
  where f.id = target_farm_id;
end;
$$;

create function public.restore_farm_for_current_user(target_farm_id uuid)
returns table (
  id uuid,
  name text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  farm_record public.farms%rowtype;
begin
  if current_user_id is null then
    raise exception 'farm_restore_permission_denied';
  end if;

  select f.*
  into farm_record
  from public.farms f
  where f.id = target_farm_id
    and f.deleted_at is not null
  for update;

  if not found then
    raise exception 'farm_restore_not_found';
  end if;

  if not exists (
    select 1
    from public.farm_members fm
    where fm.farm_id = target_farm_id
      and fm.user_id = current_user_id
      and fm.role = 'owner'
  ) then
    raise exception 'farm_restore_permission_denied';
  end if;

  if farm_record.purge_after <= now() then
    raise exception 'farm_restore_expired';
  end if;

  update public.farms f
  set deleted_at = null,
      deleted_by = null,
      purge_after = null
  where f.id = target_farm_id;

  insert into public.audit_events (
    farm_id,
    actor_user_id,
    actor_type,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    target_farm_id,
    current_user_id,
    'user',
    'farm.restore',
    'farm',
    target_farm_id,
    jsonb_build_object(
      'farmName', farm_record.name,
      'deletedAt', farm_record.deleted_at,
      'restoredAt', now()
    )
  );

  return query
  select f.id, f.name
  from public.farms f
  where f.id = target_farm_id;
end;
$$;

create function public.list_deleted_farms_for_current_user()
returns table (
  id uuid,
  name text,
  deleted_at timestamptz,
  purge_after timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select f.id, f.name, f.deleted_at, f.purge_after
  from public.farms f
  join public.farm_members fm on fm.farm_id = f.id
  where fm.user_id = auth.uid()
    and fm.role = 'owner'
    and f.deleted_at is not null
  order by f.deleted_at desc;
$$;

revoke execute on function public.trash_farm_for_current_user(uuid, text) from public;
revoke execute on function public.restore_farm_for_current_user(uuid) from public;
revoke execute on function public.list_deleted_farms_for_current_user() from public;

grant execute on function public.trash_farm_for_current_user(uuid, text) to authenticated;
grant execute on function public.restore_farm_for_current_user(uuid) to authenticated;
grant execute on function public.list_deleted_farms_for_current_user() to authenticated;
