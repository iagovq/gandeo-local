grant delete on public.notifications to authenticated;

create policy "Users can delete their notifications"
on public.notifications
for delete
to authenticated
using (
  user_id = auth.uid()
  and public.is_farm_member(farm_id)
);
