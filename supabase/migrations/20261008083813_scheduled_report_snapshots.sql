create table public.operational_report_runs (
 id uuid primary key default gen_random_uuid(),
 preset_id uuid not null references public.saved_operational_reports(id) on delete cascade,
 farm_id uuid not null references public.farms(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete cascade,
 scheduled_for timestamptz not null,
 config jsonb not null,
 locale text not null check(locale in ('es','gl')),
 status text not null default 'processing' check(status in ('processing','completed','failed')),
 lease_token uuid not null default gen_random_uuid(),
 lease_until timestamptz not null default(now()+interval '10 minutes'),
 result jsonb,
 completed_at timestamptz,
 unique(preset_id,scheduled_for)
);
create index operational_report_runs_owner_idx on public.operational_report_runs(created_by,farm_id,completed_at desc);
create index operational_report_runs_farm_idx on public.operational_report_runs(farm_id);
alter table public.operational_report_runs enable row level security;
revoke all on public.operational_report_runs from anon,authenticated;
grant select on public.operational_report_runs to authenticated;
grant all on public.operational_report_runs to service_role;
create policy report_runs_own on public.operational_report_runs for select to authenticated
 using(created_by=(select auth.uid()) and public.is_farm_member(farm_id));
-- Supersedes reminder-only scheduling. A notification is created only alongside a stored result.
revoke execute on function public.notify_due_operational_reports() from service_role;
create function public.claim_due_operational_reports() returns setof public.operational_report_runs
language plpgsql security invoker set search_path=public as $$
declare r record; v_job public.operational_report_runs; begin
 for r in select s.* from public.saved_operational_reports s join public.farms f on f.id=s.farm_id and f.deleted_at is null
 where s.recurrence<>'none' and s.next_run_at<=now()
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
create function public.complete_operational_report(p_id uuid,p_lease uuid,p_result jsonb) returns void
language plpgsql security invoker set search_path=public as $$
declare r public.operational_report_runs; s public.saved_operational_reports; v_next timestamptz; begin
 select * into r from public.operational_report_runs where id=p_id and lease_token=p_lease and status='processing' and lease_until>now() for update;
 if not found then raise exception 'report_lease_lost'; end if;
 select * into s from public.saved_operational_reports where id=r.preset_id for update;
 if not found or s.recurrence='none' then raise exception 'report_schedule_cancelled'; end if;
 if not exists(select 1 from public.farm_members where farm_id=r.farm_id and user_id=r.created_by)
 or not exists(select 1 from public.farms where id=r.farm_id and deleted_at is null) then raise exception 'farm_permission_denied'; end if;
 if jsonb_typeof(p_result)<>'object' or not (p_result ? 'rows') or octet_length(p_result::text)>12000000 then raise exception 'report_result_invalid'; end if;
 update public.operational_report_runs set status='completed',result=p_result,completed_at=now() where id=r.id;
 v_next:=r.scheduled_for;
 loop v_next:=v_next+case s.recurrence when 'weekly' then interval '7 days' else interval '1 month' end; exit when v_next>now(); end loop;
 update public.saved_operational_reports set next_run_at=v_next where id=s.id;
 insert into public.notifications(farm_id,user_id,type,title,body,action_url)
 values(r.farm_id,r.created_by,'in_app',s.title,
 case when r.locale='gl' then 'O teu informe programado xa está dispoñible.' else 'Tu informe programado ya está disponible.' end,
 '/'||r.locale||'/dashboard/tools/reports?farm='||r.farm_id::text||'&snapshot='||r.id::text);
 insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
 values(r.farm_id,null,'system','operational_report.generated','operational_report_run',r.id,jsonb_build_object('presetId',s.id,'scheduledFor',r.scheduled_for));
end; $$;
revoke all on function public.complete_operational_report(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.complete_operational_report(uuid,uuid,jsonb) to service_role;
