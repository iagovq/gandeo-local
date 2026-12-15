-- Key issuance must pass the server's commercial entitlement and role checks.
-- Clients retain only scoped listing and revocation; PostgREST cannot mint keys.
revoke insert, update on public.api_keys from anon, authenticated;
drop policy if exists "Users can create API keys for their farms" on public.api_keys;
