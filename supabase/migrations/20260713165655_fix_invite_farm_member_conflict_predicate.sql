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
  new_member_id uuid;
  new_invitation_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.is_farm_admin(target_farm_id) then raise exception 'farm_invite_permission_denied'; end if;
  if normalized_email is null or normalized_email = '' or normalized_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'farm_invite_email_invalid'; end if;
  if member_role not in ('admin', 'member', 'viewer') then raise exception 'farm_invite_role_invalid'; end if;
  select p.id into target_user_id from public.profiles p where lower(p.email) = normalized_email limit 1;
  if target_user_id is not null then
    if exists (select 1 from public.farm_members fm where fm.farm_id = target_farm_id and fm.user_id = target_user_id) then raise exception 'farm_member_already_exists'; end if;
    insert into public.farm_members (farm_id, user_id, role) values (target_farm_id, target_user_id, member_role) returning id into new_member_id;
    update public.farm_invitations as fi set status = 'accepted', accepted_by = target_user_id, accepted_at = now()
      where fi.farm_id = target_farm_id and fi.email = normalized_email and fi.status = 'pending';
    return query select 'member_added'::text, new_member_id, null::uuid; return;
  end if;
  insert into public.farm_invitations (farm_id, email, role, invited_by)
  values (target_farm_id, normalized_email, member_role, auth.uid())
  on conflict (farm_id, email) where status = 'pending'
  do update set role = excluded.role, invited_by = auth.uid(), created_at = now()
  returning id into new_invitation_id;
  return query select 'invitation_pending'::text, null::uuid, new_invitation_id;
end;
$$;
