create table public.document_analysis_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  analysis_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_start),
  constraint document_analysis_usage_period_start_check
    check (period_start = date_trunc('month', period_start)::date),
  constraint document_analysis_usage_count_check
    check (analysis_count >= 0)
);

create index document_analysis_usage_period_idx
on public.document_analysis_usage(period_start);

create trigger document_analysis_usage_set_updated_at
before update on public.document_analysis_usage
for each row execute function public.set_updated_at();

alter table public.document_analysis_usage enable row level security;

revoke all on public.document_analysis_usage from anon, authenticated;
grant select, insert, update on public.document_analysis_usage to service_role;

create function public.consume_document_analysis_quota(
  p_user_id uuid,
  p_period_start date,
  p_limit integer
)
returns table (
  allowed boolean,
  current_count integer,
  remaining integer,
  period_start date,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count integer;
  allowed_result boolean;
  remaining_result integer;
  reset_at_result timestamptz;
begin
  if p_user_id is null then
    raise exception 'document_analysis_quota_invalid_user';
  end if;

  if p_period_start <> date_trunc('month', p_period_start)::date then
    raise exception 'document_analysis_quota_invalid_period';
  end if;

  if p_limit is not null and p_limit < 0 then
    raise exception 'document_analysis_quota_invalid_limit';
  end if;

  insert into public.document_analysis_usage (user_id, period_start, analysis_count)
  values (p_user_id, p_period_start, 0)
  on conflict (user_id, period_start) do nothing;

  if p_limit is null then
    update public.document_analysis_usage
    set analysis_count = analysis_count + 1
    where user_id = p_user_id
      and period_start = p_period_start
    returning analysis_count into new_count;

    allowed_result := true;
    remaining_result := null;
  else
    update public.document_analysis_usage
    set analysis_count = analysis_count + 1
    where user_id = p_user_id
      and period_start = p_period_start
      and analysis_count < p_limit
    returning analysis_count into new_count;

    if found then
      allowed_result := true;
    else
      select analysis_count
      into new_count
      from public.document_analysis_usage
      where user_id = p_user_id
        and period_start = p_period_start;
      allowed_result := false;
    end if;

    remaining_result := greatest(0, p_limit - new_count);
  end if;

  reset_at_result := ((p_period_start + interval '1 month')::date::timestamp at time zone 'Europe/Madrid');

  return query
  select
    allowed_result,
    new_count,
    remaining_result,
    p_period_start,
    reset_at_result;
end;
$$;

revoke all on function public.consume_document_analysis_quota(uuid, date, integer) from public;
grant execute on function public.consume_document_analysis_quota(uuid, date, integer) to service_role;
