-- Security hardening: tenant and record identity fields are immutable after
-- creation. RLS still decides who may access a row, while this trigger blocks
-- direct Data API updates that try to move a row between farms/users or replace
-- its primary key, creator, creation time or private storage path.

create or replace function private.prevent_identity_field_tampering()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  old_json jsonb := to_jsonb(old);
  new_json jsonb := to_jsonb(new);
  field_name text;
begin
  foreach field_name in array array[
    'id',
    'farm_id',
    'user_id',
    'account_user_id',
    'created_by',
    'created_at',
    'storage_path'
  ] loop
    if old_json ? field_name
      and new_json ? field_name
      and (old_json ->> field_name) is distinct from (new_json ->> field_name)
    then
      raise exception 'immutable_identity_field:%', field_name
        using errcode = '42501';
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function private.prevent_identity_field_tampering() from public, anon, authenticated, service_role;

do $$
declare
  target_table text;
begin
  for target_table in
    select c.table_name
    from information_schema.columns c
    where c.table_schema = 'public'
      and c.column_name in ('id', 'farm_id', 'created_by', 'storage_path')
    group by c.table_name
    having count(*) > 0
  loop
    execute format(
      'drop trigger if exists %I on public.%I',
      target_table || '_identity_guard',
      target_table
    );
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.prevent_identity_field_tampering()',
      target_table || '_identity_guard',
      target_table
    );
  end loop;
end;
$$;

comment on function private.prevent_identity_field_tampering() is
  'Prevents direct Data API updates from changing tenant, ownership, primary-key or storage identity fields.';
