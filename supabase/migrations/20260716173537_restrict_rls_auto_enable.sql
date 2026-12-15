do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
-- Supabase's automatic RLS event trigger is infrastructure-only. Event triggers
-- execute as their owner and do not need Data API EXECUTE privileges.
revoke all on function public.rls_auto_enable()
from public, anon, authenticated, service_role;

  end if;
end $$;
