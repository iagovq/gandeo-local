create or replace function public.storage_farm_id(object_name text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
begin
  if object_name ~ '^farms/[0-9a-fA-F-]{36}/documents/[0-9a-fA-F-]{36}/' then
    return split_part(object_name, '/', 2)::uuid;
  end if;

  if object_name ~ '^farms/[0-9a-fA-F-]{36}/animals/[0-9a-fA-F-]{36}/photos/' then
    return split_part(object_name, '/', 2)::uuid;
  end if;

  if object_name ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/' then
    return split_part(object_name, '/', 1)::uuid;
  end if;

  return null;
exception
  when others then
    return null;
end;
$$;

revoke execute on function public.storage_farm_id(text) from public;
grant execute on function public.storage_farm_id(text) to authenticated;
