create or replace function public.consume_document_analysis_quota(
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
#variable_conflict use_column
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
    update public.document_analysis_usage as usage_row
    set analysis_count = usage_row.analysis_count + 1
    where usage_row.user_id = p_user_id
      and usage_row.period_start = p_period_start
    returning usage_row.analysis_count into new_count;

    allowed_result := true;
    remaining_result := null;
  else
    update public.document_analysis_usage as usage_row
    set analysis_count = usage_row.analysis_count + 1
    where usage_row.user_id = p_user_id
      and usage_row.period_start = p_period_start
      and usage_row.analysis_count < p_limit
    returning usage_row.analysis_count into new_count;

    if found then
      allowed_result := true;
    else
      select usage_row.analysis_count
      into new_count
      from public.document_analysis_usage as usage_row
      where usage_row.user_id = p_user_id
        and usage_row.period_start = p_period_start;
      allowed_result := false;
    end if;

    remaining_result := greatest(0, p_limit - new_count);
  end if;

  reset_at_result = ((p_period_start + interval '1 month')::date::timestamp at time zone 'Europe/Madrid');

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
