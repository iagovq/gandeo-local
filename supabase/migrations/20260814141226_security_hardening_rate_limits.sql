-- Keep this internal counter table protected even if privileges are changed later.
alter table public.rate_limits enable row level security;

revoke all on public.rate_limits from anon, authenticated;
revoke all on function public.check_rate_limit(text, text, integer, integer) from public;

grant execute on function public.check_rate_limit(text, text, integer, integer) to service_role;
grant select on public.rate_limits to service_role;
