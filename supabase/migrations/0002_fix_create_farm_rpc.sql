drop function if exists public.create_farm_for_current_user(text, text, text, text);

create function public.create_farm_for_current_user(
  farm_name text,
  farm_province text default null,
  farm_municipality text default null,
  farm_rega text default null
)
returns table (
  id uuid,
  name text,
  rega text,
  province text,
  municipality text,
  farm_type text,
  created_by uuid,
  created_at timestamptz,
  updated_at timestamptz,
  member_role text
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_farm_id uuid := gen_random_uuid();
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if nullif(trim(farm_name), '') is null then
    raise exception 'Farm name is required';
  end if;

  insert into public.farms (
    id,
    name,
    province,
    municipality,
    rega,
    created_by
  )
  values (
    new_farm_id,
    trim(farm_name),
    nullif(trim(farm_province), ''),
    nullif(trim(farm_municipality), ''),
    nullif(trim(farm_rega), ''),
    auth.uid()
  );

  insert into public.farm_members (
    farm_id,
    user_id,
    role
  )
  values (
    new_farm_id,
    auth.uid(),
    'owner'
  );

  return query
  select
    f.id,
    f.name,
    f.rega,
    f.province,
    f.municipality,
    f.farm_type,
    f.created_by,
    f.created_at,
    f.updated_at,
    fm.role as member_role
  from public.farms f
  join public.farm_members fm on fm.farm_id = f.id
  where f.id = new_farm_id
    and fm.user_id = auth.uid();
end;
$$;

revoke execute on function public.create_farm_for_current_user(text, text, text, text) from public;
grant execute on function public.create_farm_for_current_user(text, text, text, text) to authenticated;
