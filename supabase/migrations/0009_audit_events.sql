create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  actor_user_id uuid null references auth.users(id) on delete set null,
  actor_type text not null default 'user',
  action text not null,
  entity_type text not null,
  entity_id uuid null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_events_actor_type_check check (actor_type in ('user', 'system', 'telegram')),
  constraint audit_events_action_check check (length(trim(action)) > 0),
  constraint audit_events_entity_type_check check (length(trim(entity_type)) > 0)
);

create index audit_events_farm_created_at_idx
on public.audit_events(farm_id, created_at desc);

create index audit_events_entity_idx
on public.audit_events(entity_type, entity_id, created_at desc);

alter table public.audit_events enable row level security;

grant select, insert on public.audit_events to authenticated;

create policy "Farm admins can view audit events"
on public.audit_events
for select
to authenticated
using (public.is_farm_admin(farm_id));

create policy "Farm editors can create audit events"
on public.audit_events
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and (
    actor_user_id = auth.uid()
    or actor_user_id is null
  )
);
