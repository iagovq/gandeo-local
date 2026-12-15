alter table public.profiles
add column preferred_locale text not null default 'es',
add constraint profiles_preferred_locale_check
check (preferred_locale in ('es', 'gl'));

alter table public.alerts
add column message_key text null,
add column message_params jsonb not null default '{}'::jsonb,
add constraint alerts_message_key_check check (
  message_key is null or message_key in (
    'alert.treatment.scheduled',
    'alert.treatment.withdrawal_ending',
    'alert.birth.expected',
    'alert.birth.imminent',
    'alert.heat.expected',
    'alert.weight.stale',
    'alert.document.pending_review'
  )
),
add constraint alerts_message_params_object_check
check (jsonb_typeof(message_params) = 'object');

alter table public.notifications
add column message_key text null,
add column message_params jsonb not null default '{}'::jsonb,
add constraint notifications_message_key_check check (
  message_key is null or message_key in (
    'alert.treatment.scheduled',
    'alert.treatment.withdrawal_ending',
    'alert.birth.expected',
    'alert.birth.imminent',
    'alert.heat.expected',
    'alert.weight.stale',
    'alert.document.pending_review',
    'notification.subsidy.high_priority'
  )
),
add constraint notifications_message_params_object_check
check (jsonb_typeof(message_params) = 'object');

update public.alerts set message_key = 'alert.treatment.scheduled'
where title = 'Tratamiento programado próximo';

update public.alerts set message_key = 'alert.treatment.withdrawal_ending'
where title = 'Retirada próxima a vencer';

update public.alerts set message_key = 'alert.birth.expected'
where title = 'Parto previsto próximamente';

update public.alerts set message_key = 'alert.birth.imminent'
where title = 'Parto inminente';

update public.alerts set message_key = 'alert.heat.expected'
where title = 'Posible celo próximo';

update public.alerts set message_key = 'alert.weight.stale'
where title = 'Animal sin pesada reciente';

update public.alerts set message_key = 'alert.document.pending_review'
where title = 'Documento pendiente de revisar';

update public.notifications set message_key = 'alert.treatment.scheduled'
where title = 'Tratamiento programado próximo';

update public.notifications set message_key = 'alert.treatment.withdrawal_ending'
where title = 'Retirada próxima a vencer';

update public.notifications set message_key = 'alert.birth.expected'
where title = 'Parto previsto próximamente';

update public.notifications set message_key = 'alert.birth.imminent'
where title = 'Parto inminente';

update public.notifications set message_key = 'alert.heat.expected'
where title = 'Posible celo próximo';

update public.notifications set message_key = 'alert.weight.stale'
where title = 'Animal sin pesada reciente';

update public.notifications set message_key = 'alert.document.pending_review'
where title = 'Documento pendiente de revisar';

update public.notifications
set
  message_key = 'notification.subsidy.high_priority',
  message_params = jsonb_build_object(
    'sourceName', coalesce(substring(body from '^Fuente: ([^.]+)\.'), 'Oficial'),
    'opportunityTitle', coalesce(
      substring(body from '^Fuente: [^.]+\. (.*)\.\.\. Revisa el Radar de ayudas'),
      'Nueva ayuda o noticia relevante'
    )
  )
where title = 'Nueva ayuda relevante detectada';
