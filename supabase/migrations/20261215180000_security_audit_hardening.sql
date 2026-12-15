-- Security audit hardening (2026-12-15):
-- 1. MCP API key lifecycle metadata (key_prefix, expires_at) and owner revocation policy.
-- 2. Restrict authenticated INSERT on audit_events to actor_user_id = auth.uid() AND actor_type = 'user'.

alter table public.api_keys
  add column if not exists key_prefix text,
  add column if not exists expires_at timestamptz;

create index if not exists api_keys_expires_at_idx
  on public.api_keys(expires_at)
  where expires_at is not null;

drop policy if exists "Farm owners can revoke farm API keys" on public.api_keys;
create policy "Farm owners can revoke farm API keys"
on public.api_keys
for delete
to authenticated
using (
  exists (
    select 1
    from public.farm_members fm
    where fm.farm_id = api_keys.farm_id
      and fm.user_id = auth.uid()
      and fm.role = 'owner'
  )
);

drop policy if exists "Farm editors can create audit events" on public.audit_events;
create policy "Farm editors can create audit events"
on public.audit_events
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and actor_user_id = auth.uid()
  and actor_type = 'user'
);
