-- Back off failed runs so they cannot starve later due reports.
create or replace function public.claim_due_operational_reports() returns setof public.operational_report_runs
language plpgsql security invoker set search_path=public as $$
declare r record; v_job public.operational_report_runs; begin
 for r in select s.* from public.saved_operational_reports s join public.farms f on f.id=s.farm_id and f.deleted_at is null
 where s.recurrence<>'none' and s.next_run_at<=now()
 and not exists(select 1 from public.operational_report_runs j where j.preset_id=s.id and j.scheduled_for=s.next_run_at
   and (j.status='completed' or j.lease_until>now()))
 and exists(select 1 from public.farm_members fm where fm.farm_id=s.farm_id and fm.user_id=s.created_by)
 order by s.next_run_at limit 20 for update of s skip locked
 loop
  insert into public.operational_report_runs(preset_id,farm_id,created_by,scheduled_for,config,locale)
  values(r.id,r.farm_id,r.created_by,r.next_run_at,r.config,r.locale)
  on conflict(preset_id,scheduled_for) do update set status='processing',lease_token=gen_random_uuid(),lease_until=now()+interval '10 minutes',config=excluded.config,locale=excluded.locale
  where operational_report_runs.status='failed' or (operational_report_runs.status='processing' and operational_report_runs.lease_until<now())
  returning * into v_job;
  if found then return next v_job; end if;
 end loop;
end; $$;
revoke all on function public.claim_due_operational_reports() from public,anon,authenticated;
grant execute on function public.claim_due_operational_reports() to service_role;
