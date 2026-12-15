grant execute on function public.check_rate_limit(text, text, integer, integer) to service_role;
grant select on public.rate_limits to service_role;
