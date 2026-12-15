create table public.farm_invitations (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  email text not null,
  role text not null default 'member',
  status text not null default 'pending',
  invited_by uuid not null references auth.users(id) on delete cascade,
  accepted_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz null,
  revoked_at timestamptz null,
  constraint farm_invitations_role_check check (role in ('admin', 'member', 'viewer')),
  constraint farm_invitations_status_check check (status in ('pending', 'accepted', 'revoked')),
  constraint farm_invitations_email_check check (email = lower(trim(email)))
);

create unique index farm_invitations_pending_unique
on public.farm_invitations(farm_id, email)
where status = 'pending';

create index farm_invitations_farm_id_idx on public.farm_invitations(farm_id);
create index farm_invitations_email_idx on public.farm_invitations(email);

alter table public.farm_invitations enable row level security;

grant select, insert, update on public.farm_invitations to authenticated;

create policy "Farm admins can view invitations"
on public.farm_invitations
for select
to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm admins can create invitations"
on public.farm_invitations
for insert
to authenticated
with check (
  public.is_farm_admin(farm_id)
  and invited_by = auth.uid()
  and role in ('admin', 'member', 'viewer')
  and status = 'pending'
);

create policy "Farm admins can update invitations"
on public.farm_invitations
for update
to authenticated
using (public.is_farm_admin(farm_id))
with check (public.is_farm_admin(farm_id));

create function public.list_farm_members_for_farm(target_farm_id uuid)
returns table (
  id uuid,
  farm_id uuid,
  user_id uuid,
  email text,
  full_name text,
  role text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_farm_member(target_farm_id) then
    raise exception 'farm_members_permission_denied';
  end if;

  return query
  select
    fm.id,
    fm.farm_id,
    fm.user_id,
    p.email,
    p.full_name,
    fm.role,
    fm.created_at
  from public.farm_members fm
  left join public.profiles p on p.id = fm.user_id
  where fm.farm_id = target_farm_id
  order by
    case fm.role
      when 'owner' then 1
      when 'admin' then 2
      when 'member' then 3
      else 4
    end,
    fm.created_at asc;
end;
$$;

create function public.list_farm_invitations_for_farm(target_farm_id uuid)
returns table (
  id uuid,
  farm_id uuid,
  email text,
  role text,
  status text,
  invited_by uuid,
  accepted_by uuid,
  created_at timestamptz,
  accepted_at timestamptz,
  revoked_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'farm_invitations_permission_denied';
  end if;

  return query
  select
    fi.id,
    fi.farm_id,
    fi.email,
    fi.role,
    fi.status,
    fi.invited_by,
    fi.accepted_by,
    fi.created_at,
    fi.accepted_at,
    fi.revoked_at
  from public.farm_invitations fi
  where fi.farm_id = target_farm_id
  order by fi.created_at desc;
end;
$$;

create function public.invite_farm_member(
  target_farm_id uuid,
  member_email text,
  member_role text default 'member'
)
returns table (
  status text,
  member_id uuid,
  invitation_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_email text := lower(trim(member_email));
  target_user_id uuid;
  new_member_id uuid;
  new_invitation_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'farm_invite_permission_denied';
  end if;

  if normalized_email is null or normalized_email = '' or normalized_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'farm_invite_email_invalid';
  end if;

  if member_role not in ('admin', 'member', 'viewer') then
    raise exception 'farm_invite_role_invalid';
  end if;

  select p.id
  into target_user_id
  from public.profiles p
  where lower(p.email) = normalized_email
  limit 1;

  if target_user_id is not null then
    if exists (
      select 1
      from public.farm_members fm
      where fm.farm_id = target_farm_id
        and fm.user_id = target_user_id
    ) then
      raise exception 'farm_member_already_exists';
    end if;

    insert into public.farm_members (farm_id, user_id, role)
    values (target_farm_id, target_user_id, member_role)
    returning id into new_member_id;

    update public.farm_invitations
    set
      status = 'accepted',
      accepted_by = target_user_id,
      accepted_at = now()
    where farm_id = target_farm_id
      and email = normalized_email
      and status = 'pending';

    return query select 'member_added'::text, new_member_id, null::uuid;
    return;
  end if;

  insert into public.farm_invitations (
    farm_id,
    email,
    role,
    invited_by
  )
  values (
    target_farm_id,
    normalized_email,
    member_role,
    auth.uid()
  )
  on conflict (farm_id, email) where status = 'pending'
  do update set
    role = excluded.role,
    invited_by = auth.uid(),
    created_at = now()
  returning id into new_invitation_id;

  return query select 'invitation_pending'::text, null::uuid, new_invitation_id;
end;
$$;

create function public.update_farm_member_role(
  target_member_id uuid,
  member_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_farm_id uuid;
  target_role text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if member_role not in ('admin', 'member', 'viewer') then
    raise exception 'farm_member_role_invalid';
  end if;

  select fm.farm_id, fm.role
  into target_farm_id, target_role
  from public.farm_members fm
  where fm.id = target_member_id;

  if target_farm_id is null then
    raise exception 'farm_member_not_found';
  end if;

  if target_role = 'owner' then
    raise exception 'farm_owner_role_locked';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'farm_member_permission_denied';
  end if;

  update public.farm_members
  set role = member_role
  where id = target_member_id;
end;
$$;

create function public.remove_farm_member(target_member_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_farm_id uuid;
  target_role text;
  target_user_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select fm.farm_id, fm.role, fm.user_id
  into target_farm_id, target_role, target_user_id
  from public.farm_members fm
  where fm.id = target_member_id;

  if target_farm_id is null then
    raise exception 'farm_member_not_found';
  end if;

  if target_role = 'owner' then
    raise exception 'farm_owner_cannot_be_removed';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'farm_member_cannot_remove_self';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'farm_member_permission_denied';
  end if;

  delete from public.farm_members
  where id = target_member_id;
end;
$$;

create function public.accept_current_user_farm_invitations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_email text;
  accepted_count integer := 0;
  invitation record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select lower(trim(p.email))
  into current_email
  from public.profiles p
  where p.id = auth.uid();

  if current_email is null or current_email = '' then
    return 0;
  end if;

  for invitation in
    select *
    from public.farm_invitations fi
    where fi.email = current_email
      and fi.status = 'pending'
  loop
    insert into public.farm_members (farm_id, user_id, role)
    values (invitation.farm_id, auth.uid(), invitation.role)
    on conflict (farm_id, user_id) do nothing;

    update public.farm_invitations
    set
      status = 'accepted',
      accepted_by = auth.uid(),
      accepted_at = now()
    where id = invitation.id;

    accepted_count := accepted_count + 1;
  end loop;

  return accepted_count;
end;
$$;

revoke execute on function public.list_farm_members_for_farm(uuid) from public;
revoke execute on function public.list_farm_invitations_for_farm(uuid) from public;
revoke execute on function public.invite_farm_member(uuid, text, text) from public;
revoke execute on function public.update_farm_member_role(uuid, text) from public;
revoke execute on function public.remove_farm_member(uuid) from public;
revoke execute on function public.accept_current_user_farm_invitations() from public;

grant execute on function public.list_farm_members_for_farm(uuid) to authenticated;
grant execute on function public.list_farm_invitations_for_farm(uuid) to authenticated;
grant execute on function public.invite_farm_member(uuid, text, text) to authenticated;
grant execute on function public.update_farm_member_role(uuid, text) to authenticated;
grant execute on function public.remove_farm_member(uuid) to authenticated;
grant execute on function public.accept_current_user_farm_invitations() to authenticated;
