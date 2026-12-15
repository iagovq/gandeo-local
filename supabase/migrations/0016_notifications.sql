alter table public.transactions
drop constraint transactions_status_check;

alter table public.transactions
add constraint transactions_status_check
check (status in ('draft', 'confirmed', 'rejected', 'cancelled'));

alter table public.animals
drop constraint animals_status_check;

alter table public.animals
add constraint animals_status_check
check (status in ('active', 'sold', 'dead', 'missing', 'archived', 'exported'));

alter table public.animal_events
drop constraint animal_events_type_check;

alter table public.animal_events
add constraint animal_events_type_check
check (type in ('created', 'updated', 'status_changed', 'note', 'retired'));

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  alert_id uuid null references public.alerts(id) on delete set null,
  type text not null,
  title text not null,
  body text null,
  read_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint notifications_type_check check (type in ('email', 'push', 'in_app')),
  constraint notifications_title_check check (length(trim(title)) > 0)
);

create index notifications_user_created_at_idx
on public.notifications(user_id, created_at desc);

create index notifications_farm_unread_idx
on public.notifications(farm_id, user_id, created_at desc)
where read_at is null;

alter table public.notifications enable row level security;

grant select, insert, update on public.notifications to authenticated;

create policy "Users can view their notifications"
on public.notifications
for select
to authenticated
using (
  user_id = auth.uid()
  and public.is_farm_member(farm_id)
);

create policy "Farm editors can create notifications"
on public.notifications
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and exists (
    select 1
    from public.farm_members fm
    where fm.farm_id = notifications.farm_id
      and fm.user_id = notifications.user_id
  )
);

create policy "Users can mark their notifications read"
on public.notifications
for update
to authenticated
using (
  user_id = auth.uid()
  and public.is_farm_member(farm_id)
)
with check (
  user_id = auth.uid()
  and public.is_farm_member(farm_id)
);
