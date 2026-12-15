create table public.saved_operational_reports (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check(length(btrim(title)) between 1 and 100),
  config jsonb not null check(jsonb_typeof(config)='object' and octet_length(config::text)<=12000),
  locale text not null default 'es' check(locale in ('es','gl')),
  recurrence text not null default 'none' check(recurrence in ('none','weekly','monthly')),
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(farm_id,created_by,title)
);
create index saved_operational_reports_owner_idx on public.saved_operational_reports(created_by,farm_id);
create index saved_operational_reports_due_idx on public.saved_operational_reports(next_run_at) where recurrence<>'none';
alter table public.saved_operational_reports enable row level security;
grant select,insert,update,delete on public.saved_operational_reports to authenticated;
grant all on public.saved_operational_reports to service_role;
revoke all on public.saved_operational_reports from anon;
create policy saved_reports_own on public.saved_operational_reports to authenticated
 using(created_by=(select auth.uid()) and public.is_farm_member(farm_id))
 with check(created_by=(select auth.uid()) and public.can_edit_farm(farm_id));

create function public.save_operational_report(p_farm_id uuid,p_config jsonb,p_locale text,p_recurrence text)
returns uuid language plpgsql security invoker set search_path=public as $$
declare v_id uuid; begin
 if auth.uid() is null or not public.can_edit_farm(p_farm_id) then raise exception 'farm_permission_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,109));
 if (select count(*) from public.saved_operational_reports where farm_id=p_farm_id and created_by=auth.uid())>=30
 and not exists(select 1 from public.saved_operational_reports where farm_id=p_farm_id and created_by=auth.uid() and title=p_config->>'title') then raise exception 'saved_reports_limit'; end if;
 insert into public.saved_operational_reports(farm_id,created_by,title,config,locale,recurrence,next_run_at)
 values(p_farm_id,auth.uid(),p_config->>'title',p_config,p_locale,p_recurrence,
 case p_recurrence when 'weekly' then now()+interval '7 days' when 'monthly' then now()+interval '1 month' else null end)
 on conflict(farm_id,created_by,title) do update set config=excluded.config,locale=excluded.locale,recurrence=excluded.recurrence,
 next_run_at=case when saved_operational_reports.recurrence=excluded.recurrence then saved_operational_reports.next_run_at else excluded.next_run_at end,updated_at=now()
 returning id into v_id;
 insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata)
 values(p_farm_id,auth.uid(),'user','operational_report.saved','saved_operational_report',v_id,jsonb_build_object('recurrence',p_recurrence));
 return v_id;
end; $$;
revoke all on function public.save_operational_report(uuid,jsonb,text,text) from public,anon;
grant execute on function public.save_operational_report(uuid,jsonb,text,text) to authenticated;

create function public.delete_saved_operational_report(p_farm_id uuid,p_id uuid)
returns void language plpgsql security invoker set search_path=public as $$
begin
 if auth.uid() is null or not public.can_edit_farm(p_farm_id) then raise exception 'farm_permission_denied'; end if;
 delete from public.saved_operational_reports where id=p_id and farm_id=p_farm_id and created_by=auth.uid();
 if not found then raise exception 'saved_report_not_found'; end if;
 insert into public.audit_events(farm_id,actor_user_id,actor_type,action,entity_type,entity_id)
 values(p_farm_id,auth.uid(),'user','operational_report.deleted','saved_operational_report',p_id);
end; $$;
revoke all on function public.delete_saved_operational_report(uuid,uuid) from public,anon;
grant execute on function public.delete_saved_operational_report(uuid,uuid) to authenticated;

-- Scheduling only creates a private in-app reminder. It never emails or confirms data.
create function public.notify_due_operational_reports() returns integer
language plpgsql security invoker set search_path=public as $$
declare r record; v_next timestamptz; v_count integer:=0; begin
 for r in select s.* from public.saved_operational_reports s
 join public.farms f on f.id=s.farm_id and f.deleted_at is null
 where s.recurrence<>'none' and s.next_run_at<=now()
 and exists(select 1 from public.farm_members fm where fm.farm_id=s.farm_id and fm.user_id=s.created_by)
 order by s.next_run_at limit 200 for update of s skip locked
 loop
  insert into public.notifications(farm_id,user_id,type,title,body,action_url)
  values(r.farm_id,r.created_by,'in_app',r.title,
   case when r.locale='gl' then 'Toca revisar o informe gardado. Ábreo para xeralo cos datos actuais.' else 'Toca revisar el informe guardado. Ábrelo para generarlo con los datos actuales.' end,
   '/'||r.locale||'/dashboard/tools/reports?farm='||r.farm_id::text||'&preset='||r.id::text);
  v_next:=r.next_run_at;
  loop
   v_next:=v_next+case r.recurrence when 'weekly' then interval '7 days' else interval '1 month' end;
   exit when v_next>now();
  end loop;
  update public.saved_operational_reports set next_run_at=v_next where id=r.id;
  v_count:=v_count+1;
 end loop;
 return v_count;
end; $$;
revoke all on function public.notify_due_operational_reports() from public,anon,authenticated;
grant execute on function public.notify_due_operational_reports() to service_role;
