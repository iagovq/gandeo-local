drop policy if exists "Farm editors can create contacts" on public.contacts;
drop policy if exists "Farm editors can update contacts" on public.contacts;
drop policy if exists "Farm admins can delete contacts" on public.contacts;

create policy "Farm editors can create contacts"
on public.contacts
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update contacts"
on public.contacts
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete contacts"
on public.contacts
for delete
to authenticated
using (public.is_farm_admin(farm_id));

drop policy if exists "Farm members can view transactions" on public.transactions;
drop policy if exists "Farm editors can create transactions" on public.transactions;
drop policy if exists "Farm editors can update transactions" on public.transactions;
drop policy if exists "Farm admins can delete transactions" on public.transactions;

create policy "Farm members can view transactions"
on public.transactions
for select
to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create transactions"
on public.transactions
for insert
to authenticated
with check (
  public.can_edit_farm(farm_id)
  and created_by = auth.uid()
);

create policy "Farm editors can update transactions"
on public.transactions
for update
to authenticated
using (public.can_edit_farm(farm_id))
with check (public.can_edit_farm(farm_id));

create policy "Farm admins can delete transactions"
on public.transactions
for delete
to authenticated
using (public.is_farm_admin(farm_id));
