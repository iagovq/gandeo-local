-- Private per-user, per-farm Gandiño chat history (Cloud + Local).
-- Never a source of truth for operational farm records; purely conversational history.

create table if not exists public.gandino_conversations (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_gandino_conversations_user_farm_updated
  on public.gandino_conversations (user_id, farm_id, updated_at desc);

create table if not exists public.gandino_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.gandino_conversations(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '' check (char_length(content) <= 24000),
  visuals jsonb check (visuals is null or (jsonb_typeof(visuals) = 'array' and octet_length(visuals::text) <= 64000)),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_gandino_messages_conversation_created
  on public.gandino_messages (conversation_id, created_at asc);

alter table public.gandino_conversations enable row level security;
alter table public.gandino_messages enable row level security;

revoke all on public.gandino_conversations from anon, authenticated;
revoke all on public.gandino_messages from anon, authenticated;

grant select, insert, update, delete on public.gandino_conversations to authenticated;
grant select, insert, delete on public.gandino_messages to authenticated;
grant all on public.gandino_conversations to service_role;
grant all on public.gandino_messages to service_role;

create policy gandino_conversations_own_farm on public.gandino_conversations
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.farm_members fm
      where fm.farm_id = gandino_conversations.farm_id
        and fm.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.farm_members fm
      where fm.farm_id = gandino_conversations.farm_id
        and fm.user_id = (select auth.uid())
    )
  );

create policy gandino_messages_own_farm on public.gandino_messages
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.gandino_conversations c
      where c.id = gandino_messages.conversation_id
        and c.user_id = (select auth.uid())
        and c.farm_id = gandino_messages.farm_id
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.gandino_conversations c
      where c.id = gandino_messages.conversation_id
        and c.user_id = (select auth.uid())
        and c.farm_id = gandino_messages.farm_id
    )
  );
