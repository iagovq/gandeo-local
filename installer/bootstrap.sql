CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticator LOGIN NOINHERIT;
GRANT anon, authenticated, service_role TO authenticator;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text UNIQUE NOT NULL,last_sign_in_at timestamptz);
CREATE FUNCTION auth.jwt() RETURNS jsonb STABLE LANGUAGE sql AS $$
 SELECT nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
CREATE FUNCTION auth.uid() RETURNS uuid STABLE LANGUAGE sql AS $$
 SELECT (auth.jwt()->>'sub')::uuid
$$;
CREATE TABLE storage.buckets(id text PRIMARY KEY, name text UNIQUE, public boolean, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets(id),
 name text NOT NULL, owner uuid NOT NULL, mime text NOT NULL, original bytea NOT NULL,
 created_at timestamptz DEFAULT now(), UNIQUE(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public,storage,auth,extensions TO anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated,service_role;
GRANT SELECT ON storage.buckets TO authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE,SELECT ON SEQUENCES TO authenticated,service_role;
CREATE SCHEMA gandeo_local;
CREATE TABLE gandeo_local.history(file text PRIMARY KEY,hash text NOT NULL);
