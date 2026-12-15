create table public.rate_limits (
  key_hash text not null,
  action text not null,
  window_start timestamptz not null,
  count integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (key_hash, action, window_start),
  constraint rate_limits_count_check check (count > 0),
  constraint rate_limits_action_check check (length(trim(action)) > 0),
  constraint rate_limits_key_hash_check check (length(trim(key_hash)) > 0)
);

create index rate_limits_cleanup_idx
on public.rate_limits(window_start);

create trigger rate_limits_set_updated_at
before update on public.rate_limits
for each row execute function public.set_updated_at();

create function public.check_rate_limit(
  p_key_hash text,
  p_action text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  current_count integer,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_window timestamptz;
  next_reset timestamptz;
  new_count integer;
begin
  if p_limit <= 0 then
    raise exception 'rate_limit_invalid_limit';
  end if;

  if p_window_seconds <= 0 then
    raise exception 'rate_limit_invalid_window';
  end if;

  current_window := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds
  );
  next_reset := current_window + make_interval(secs => p_window_seconds);

  delete from public.rate_limits
  where window_start < now() - interval '2 days';

  insert into public.rate_limits (
    key_hash,
    action,
    window_start,
    count
  )
  values (
    p_key_hash,
    p_action,
    current_window,
    1
  )
  on conflict (key_hash, action, window_start)
  do update set count = public.rate_limits.count + 1
  returning count into new_count;

  return query
  select
    new_count <= p_limit,
    new_count,
    next_reset;
end;
$$;

revoke all on public.rate_limits from anon, authenticated;
revoke execute on function public.check_rate_limit(text, text, integer, integer) from public;
