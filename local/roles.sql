\getenv pass POSTGRES_PASSWORD
ALTER ROLE authenticator PASSWORD :'pass';
ALTER ROLE supabase_auth_admin PASSWORD :'pass';
ALTER ROLE supabase_storage_admin PASSWORD :'pass';
