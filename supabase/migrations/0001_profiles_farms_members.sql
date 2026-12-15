create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.farms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rega text null,
  province text null,
  municipality text null,
  farm_type text not null default 'beef_cattle',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint farms_farm_type_check check (farm_type in ('beef_cattle'))
);

create table public.farm_members (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner',
  created_at timestamptz not null default now(),
  constraint farm_members_role_check check (role in ('owner', 'admin', 'member', 'viewer')),
  constraint farm_members_farm_id_user_id_key unique (farm_id, user_id)
);

create index farm_members_farm_id_idx on public.farm_members(farm_id);
create index farm_members_user_id_idx on public.farm_members(user_id);
create index farms_created_by_idx on public.farms(created_by);

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.farms to authenticated;
grant select, insert on public.farm_members to authenticated;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger farms_set_updated_at
before update on public.farms
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.farms enable row level security;
alter table public.farm_members enable row level security;

-- SECURITY DEFINER evita políticas recursivas al consultar farm_members desde RLS.
-- Las funciones fijan search_path y solo devuelven información del usuario auth.uid().
create function public.is_farm_member(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farm_members
    where farm_id = target_farm_id
      and user_id = auth.uid()
  );
$$;

create function public.is_farm_admin(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farm_members
    where farm_id = target_farm_id
      and user_id = auth.uid()
      and role in ('owner', 'admin')
  );
$$;

create function public.is_farm_owner(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farm_members
    where farm_id = target_farm_id
      and user_id = auth.uid()
      and role = 'owner'
  );
$$;

create function public.is_farm_creator(target_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.farms
    where id = target_farm_id
      and created_by = auth.uid()
  );
$$;

revoke execute on function public.is_farm_member(uuid) from public;
revoke execute on function public.is_farm_admin(uuid) from public;
revoke execute on function public.is_farm_owner(uuid) from public;
revoke execute on function public.is_farm_creator(uuid) from public;
grant execute on function public.is_farm_member(uuid) to authenticated;
grant execute on function public.is_farm_admin(uuid) to authenticated;
grant execute on function public.is_farm_owner(uuid) to authenticated;
grant execute on function public.is_farm_creator(uuid) to authenticated;

create policy "Users can view their own profile"
on public.profiles
for select
to authenticated
using (id = auth.uid());

create policy "Users can create their own profile"
on public.profiles
for insert
to authenticated
with check (id = auth.uid());

create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "Farm members can view farms"
on public.farms
for select
to authenticated
using (public.is_farm_member(id));

create policy "Users can create their own farms"
on public.farms
for insert
to authenticated
with check (created_by = auth.uid());

create policy "Farm owners and admins can update farms"
on public.farms
for update
to authenticated
using (public.is_farm_admin(id))
with check (public.is_farm_admin(id));

create policy "Farm owners can delete farms"
on public.farms
for delete
to authenticated
using (public.is_farm_owner(id));

create policy "Farm members can view farm memberships"
on public.farm_members
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Users can create their initial owner membership"
on public.farm_members
for insert
to authenticated
with check (
  user_id = auth.uid()
  and role = 'owner'
  and public.is_farm_creator(farm_id)
);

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
  new_farm public.farms%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if nullif(trim(farm_name), '') is null then
    raise exception 'Farm name is required';
  end if;

  insert into public.farms (
    name,
    province,
    municipality,
    rega,
    created_by
  )
  values (
    trim(farm_name),
    nullif(trim(farm_province), ''),
    nullif(trim(farm_municipality), ''),
    nullif(trim(farm_rega), ''),
    auth.uid()
  )
  returning * into new_farm;

  insert into public.farm_members (
    farm_id,
    user_id,
    role
  )
  values (
    new_farm.id,
    auth.uid(),
    'owner'
  );

  return query
  select
    new_farm.id,
    new_farm.name,
    new_farm.rega,
    new_farm.province,
    new_farm.municipality,
    new_farm.farm_type,
    new_farm.created_by,
    new_farm.created_at,
    new_farm.updated_at,
    'owner'::text;
end;
$$;

revoke execute on function public.create_farm_for_current_user(text, text, text, text) from public;
grant execute on function public.create_farm_for_current_user(text, text, text, text) to authenticated;
