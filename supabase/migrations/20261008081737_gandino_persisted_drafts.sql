-- Server-owned proposals. Operational records are written only after human confirmation.
create table public.gandino_action_drafts (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  batch_id uuid not null,
  position integer not null check (position between 0 and 11),
  draft jsonb not null check (jsonb_typeof(draft) = 'object' and octet_length(draft::text) <= 12000),
  resolved jsonb not null default '{}'::jsonb check (jsonb_typeof(resolved) = 'object'),
  status text not null default 'pending' check (status in ('pending','saving','saved','discarded','unknown')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  completed_at timestamptz,
  unique(batch_id, position)
);
create index gandino_action_drafts_owner_idx on public.gandino_action_drafts(created_by, farm_id, status, created_at desc);
create index gandino_action_drafts_farm_idx on public.gandino_action_drafts(farm_id);
alter table public.gandino_action_drafts enable row level security;
revoke all on public.gandino_action_drafts from anon, authenticated;
grant select on public.gandino_action_drafts to authenticated;
grant all on public.gandino_action_drafts to service_role;
create policy gandino_action_drafts_read_own on public.gandino_action_drafts
  for select to authenticated using (created_by = auth.uid() and public.can_edit_farm(farm_id));
comment on table public.gandino_action_drafts is 'Private server-owned Gandiño proposals; pending claim is atomic, uncertain results cannot be retried blindly.';
