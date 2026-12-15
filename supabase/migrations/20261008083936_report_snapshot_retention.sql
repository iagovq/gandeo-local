alter table public.operational_report_runs alter column preset_id drop not null;
alter table public.operational_report_runs drop constraint operational_report_runs_preset_id_fkey;
alter table public.operational_report_runs add constraint operational_report_runs_preset_id_fkey foreign key(preset_id) references public.saved_operational_reports(id) on delete set null;
