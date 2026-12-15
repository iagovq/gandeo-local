alter table public.api_keys
add column access_level text not null default 'read';

alter table public.api_keys
add constraint api_keys_access_level_check
check (access_level in ('read', 'write', 'admin'));

-- Existing MCP keys could already create medications and upload documents.
-- Keep that behavior after adding explicit scopes.
update public.api_keys
set access_level = 'write'
where access_level = 'read';
