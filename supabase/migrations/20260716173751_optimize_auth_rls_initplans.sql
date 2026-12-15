-- Cache auth.uid()/auth.jwt() once per statement instead of re-evaluating them
-- for every candidate row. The guarded list is the exact advisor output at the
-- time of this migration, so a missing or renamed policy fails closed.
do $$
declare
  policy_row record;
  optimized_qual text;
  optimized_check text;
  matched_policy_count integer := 0;
  expected_policy_count constant integer := 43;
begin
  for policy_row in
    select p.schemaname, p.tablename, p.policyname, p.qual, p.with_check
    from pg_policies p
    join (
      values
        ('profiles', 'Users can view their own profile'),
        ('farms', 'Users can create their own farms'),
        ('farm_members', 'Users can create their initial owner membership'),
        ('audit_events', 'Farm editors can create audit events'),
        ('animals', 'Farm editors can create animals'),
        ('animal_events', 'Farm editors can create animal events'),
        ('transaction_animals', 'Farm editors can create transaction animals'),
        ('lots', 'Farm editors can create lots'),
        ('document_animals', 'Farm editors can create document animals'),
        ('feed_products', 'Farm editors can create feed products'),
        ('feed_stock_movements', 'Farm editors can create feed movements'),
        ('medications', 'Farm editors can create medications'),
        ('treatments', 'Farm editors can create treatments'),
        ('heat_detections', 'Farm editors can create heat detections'),
        ('breeding_events', 'Farm editors can create breeding events'),
        ('pregnancy_checks', 'Farm editors can create pregnancy checks'),
        ('births', 'Farm editors can create births'),
        ('birth_offspring', 'Farm editors can create birth offspring'),
        ('weight_records', 'Farm editors can create weight records'),
        ('animal_photos', 'Farm editors can create animal photos'),
        ('alerts', 'Farm editors can create alerts'),
        ('farm_invitations', 'Farm admins can create invitations'),
        ('notifications', 'Users can view their notifications'),
        ('contacts', 'Farm editors can create contacts'),
        ('notifications', 'Users can mark their notifications read'),
        ('pastures', 'Farm editors can create pastures'),
        ('pasture_rotations', 'Farm editors can create pasture rotations'),
        ('transactions', 'Farm editors can create transactions'),
        ('custom_calendar_events', 'Miembros pueden ver los eventos de la explotación'),
        ('custom_calendar_events', 'Miembros editores pueden crear eventos'),
        ('custom_calendar_events', 'Miembros editores pueden actualizar eventos'),
        ('custom_calendar_events', 'Solo administradores pueden eliminar eventos'),
        ('notifications', 'Users can delete their notifications'),
        ('api_keys', 'Users can view their own API keys'),
        ('api_keys', 'Users can create API keys for their farms'),
        ('api_keys', 'Users can delete their own API keys'),
        ('animal_lot_memberships', 'Farm editors can create animal lot memberships'),
        ('profiles', 'Users can create their own profile'),
        ('profiles', 'Users can update their own profile'),
        ('documents', 'Farm editors can create documents'),
        ('document_files', 'Farm editors can create document files'),
        ('document_extractions', 'Farm editors can create document extractions'),
        ('document_read_results', 'Farm editors can create document read results')
    ) as target(tablename, policyname)
      on target.tablename = p.tablename
      and target.policyname = p.policyname
    where p.schemaname = 'public'
  loop
    matched_policy_count := matched_policy_count + 1;
    optimized_qual := case
      when policy_row.qual is null then null
      else replace(
        replace(policy_row.qual, 'auth.uid()', '(select auth.uid())'),
        'auth.jwt()',
        '(select auth.jwt())'
      )
    end;
    optimized_check := case
      when policy_row.with_check is null then null
      else replace(
        replace(policy_row.with_check, 'auth.uid()', '(select auth.uid())'),
        'auth.jwt()',
        '(select auth.jwt())'
      )
    end;

    execute format(
      'alter policy %I on %I.%I%s%s',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename,
      case when optimized_qual is null then '' else format(' using (%s)', optimized_qual) end,
      case when optimized_check is null then '' else format(' with check (%s)', optimized_check) end
    );
  end loop;

  if matched_policy_count <> expected_policy_count then
    raise exception 'rls_policy_count_mismatch: expected %, found %',
      expected_policy_count,
      matched_policy_count;
  end if;
end;
$$;
