create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  token_hash text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  last_used_at timestamptz null,
  created_at timestamptz not null default now()
);

create index api_keys_user_id_idx on public.api_keys(user_id);
create index api_keys_farm_id_idx on public.api_keys(farm_id);
create index api_keys_token_hash_idx on public.api_keys(token_hash);

alter table public.api_keys enable row level security;

grant select, insert, delete on public.api_keys to authenticated;

create policy "Users can view their own API keys"
on public.api_keys
for select
to authenticated
using (user_id = auth.uid());

create policy "Users can create API keys for their farms"
on public.api_keys
for insert
to authenticated
with check (
  user_id = auth.uid()
  and public.is_farm_member(farm_id)
);

create policy "Users can delete their own API keys"
on public.api_keys
for delete
to authenticated
using (user_id = auth.uid());
