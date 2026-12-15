revoke all on public.market_sources, public.market_quotes, public.market_source_checks from anon, authenticated, service_role;
revoke all on public.farm_market_settings, public.animal_market_profiles, public.feed_market_mappings from anon, authenticated, service_role;

grant select on public.market_sources, public.market_quotes, public.market_source_checks to authenticated;
grant select, insert, update on public.market_sources to service_role;
grant select, insert on public.market_quotes, public.market_source_checks to service_role;

grant select, insert, update, delete on public.farm_market_settings, public.animal_market_profiles, public.feed_market_mappings to authenticated;
grant select, insert, update, delete on public.farm_market_settings, public.animal_market_profiles, public.feed_market_mappings to service_role;
