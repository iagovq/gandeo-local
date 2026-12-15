alter table public.farm_invitations
add column if not exists expires_at timestamptz;

update public.farm_invitations
set expires_at = coalesce(expires_at, created_at + interval '7 days')
where expires_at is null;

alter table public.farm_invitations
alter column expires_at set default (now() + interval '7 days'),
alter column expires_at set not null;

create index if not exists farm_invitations_email_status_expires_idx
on public.farm_invitations(email, status, expires_at);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
on public.profiles
for insert
to authenticated
with check (
  id = auth.uid()
  and lower(email) = lower(auth.jwt() ->> 'email')
);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (
  id = auth.uid()
  and lower(email) = lower(auth.jwt() ->> 'email')
);

drop policy if exists "Farm members can view contacts" on public.contacts;
create policy "Farm members can view contacts"
on public.contacts
for select
to authenticated
using (public.is_farm_member(farm_id));

drop policy if exists "Farm members can create documents" on public.documents;
create policy "Farm editors can create documents"
on public.documents
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and uploaded_by = auth.uid()
);

drop policy if exists "Farm members can create document files" on public.document_files;
create policy "Farm editors can create document files"
on public.document_files
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and uploaded_by = auth.uid()
);

drop policy if exists "Farm members can create document extractions" on public.document_extractions;
create policy "Farm editors can create document extractions"
on public.document_extractions
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

drop policy if exists "Farm members can create document read results" on public.document_read_results;
create policy "Farm editors can create document read results"
on public.document_read_results
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

drop policy if exists "Farm members can upload private document objects" on storage.objects;
create policy "Farm editors can upload private document objects"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'farm-documents'
  and public.can_edit_farm(public.storage_farm_id(name))
  and owner = auth.uid()
);

drop policy if exists "Farm members can upload animal photos" on storage.objects;
create policy "Farm editors can upload animal photos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'animal-photos'
  and public.can_edit_farm(public.storage_farm_id(name))
  and owner = auth.uid()
);

create or replace function public.invite_farm_member(
  target_farm_id uuid,
  member_email text,
  member_role text default 'member'
)
returns table (status text, member_id uuid, invitation_id uuid)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  normalized_email text := lower(trim(member_email));
  target_user_id uuid;
  new_invitation_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'farm_invite_permission_denied';
  end if;

  if not exists (
    select 1 from public.farms f
    where f.id = target_farm_id and f.deleted_at is null
  ) then
    raise exception 'farm_invite_farm_not_found';
  end if;

  if normalized_email is null
    or normalized_email = ''
    or normalized_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  then
    raise exception 'farm_invite_email_invalid';
  end if;

  if member_role not in ('admin', 'member', 'viewer') then
    raise exception 'farm_invite_role_invalid';
  end if;

  select u.id
  into target_user_id
  from auth.users u
  where lower(u.email) = normalized_email
  limit 1;

  if target_user_id is not null and exists (
    select 1
    from public.farm_members fm
    where fm.farm_id = target_farm_id
      and fm.user_id = target_user_id
  ) then
    raise exception 'farm_member_already_exists';
  end if;

  insert into public.farm_invitations (
    farm_id,
    email,
    role,
    status,
    invited_by,
    accepted_by,
    accepted_at,
    revoked_at,
    created_at,
    expires_at
  )
  values (
    target_farm_id,
    normalized_email,
    member_role,
    'pending',
    auth.uid(),
    null,
    null,
    null,
    now(),
    now() + interval '7 days'
  )
  on conflict (farm_id, email) where status = 'pending'
  do update set
    role = excluded.role,
    invited_by = auth.uid(),
    accepted_by = null,
    accepted_at = null,
    revoked_at = null,
    created_at = now(),
    expires_at = now() + interval '7 days'
  returning id into new_invitation_id;

  return query select 'invitation_pending'::text, null::uuid, new_invitation_id;
end;
$$;

create or replace function public.accept_current_user_farm_invitations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_email text := lower(trim(auth.jwt() ->> 'email'));
  accepted_count integer := 0;
  invitation record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if current_email is null or current_email = '' then
    return 0;
  end if;

  for invitation in
    select fi.*
    from public.farm_invitations fi
    join public.farms f on f.id = fi.farm_id
    where fi.email = current_email
      and fi.status = 'pending'
      and fi.expires_at > now()
      and f.deleted_at is null
    for update of fi
  loop
    insert into public.farm_members (farm_id, user_id, role)
    values (invitation.farm_id, auth.uid(), invitation.role)
    on conflict (farm_id, user_id) do nothing;

    update public.farm_invitations
    set
      status = 'accepted',
      accepted_by = auth.uid(),
      accepted_at = now(),
      revoked_at = null
    where id = invitation.id;

    accepted_count := accepted_count + 1;
  end loop;

  return accepted_count;
end;
$$;

create or replace function public.cancel_farm_invitation(target_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_farm_id uuid;
begin
  select fi.farm_id
  into target_farm_id
  from public.farm_invitations fi
  where fi.id = target_invitation_id
    and fi.status = 'pending';

  if target_farm_id is null then
    raise exception 'farm_invitation_not_found';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'farm_invite_permission_denied';
  end if;

  update public.farm_invitations
  set status = 'revoked', revoked_at = now()
  where id = target_invitation_id;
end;
$$;

create or replace function public.resend_farm_invitation(target_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  target_farm_id uuid;
begin
  select fi.farm_id
  into target_farm_id
  from public.farm_invitations fi
  where fi.id = target_invitation_id
    and fi.status = 'pending';

  if target_farm_id is null then
    raise exception 'farm_invitation_not_found';
  end if;

  if not public.is_farm_admin(target_farm_id) then
    raise exception 'farm_invite_permission_denied';
  end if;

  update public.farm_invitations
  set
    invited_by = auth.uid(),
    created_at = now(),
    expires_at = now() + interval '7 days'
  where id = target_invitation_id;

  return target_invitation_id;
end;
$$;

create or replace function public.update_farm_member_role(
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
  target_user_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if member_role not in ('admin', 'member', 'viewer') then
    raise exception 'farm_member_role_invalid';
  end if;

  select fm.farm_id, fm.role, fm.user_id
  into target_farm_id, target_role, target_user_id
  from public.farm_members fm
  where fm.id = target_member_id
  for update;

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

  if member_role = 'member' then
    delete from public.api_keys
    where farm_id = target_farm_id
      and user_id = target_user_id
      and access_level in ('write', 'admin');
  elsif member_role = 'viewer' then
    delete from public.api_keys
    where farm_id = target_farm_id
      and user_id = target_user_id;
  end if;
end;
$$;

create or replace function public.remove_farm_member(target_member_id uuid)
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
  where fm.id = target_member_id
  for update;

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

  delete from public.api_keys
  where farm_id = target_farm_id
    and user_id = target_user_id;

  delete from public.farm_members
  where id = target_member_id;
end;
$$;

revoke execute on function public.invite_farm_member(uuid, text, text) from public;
revoke execute on function public.accept_current_user_farm_invitations() from public;
revoke execute on function public.cancel_farm_invitation(uuid) from public;
revoke execute on function public.resend_farm_invitation(uuid) from public;
revoke execute on function public.update_farm_member_role(uuid, text) from public;
revoke execute on function public.remove_farm_member(uuid) from public;

grant execute on function public.invite_farm_member(uuid, text, text) to authenticated;
grant execute on function public.accept_current_user_farm_invitations() to authenticated;
grant execute on function public.cancel_farm_invitation(uuid) to authenticated;
grant execute on function public.resend_farm_invitation(uuid) to authenticated;
grant execute on function public.update_farm_member_role(uuid, text) to authenticated;
grant execute on function public.remove_farm_member(uuid) to authenticated;
