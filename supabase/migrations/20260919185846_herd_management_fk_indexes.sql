-- Cover the user foreign keys introduced with the management history tables.
create index if not exists lot_sire_exposures_created_by_idx
  on public.lot_sire_exposures(created_by);

create index if not exists management_alert_preferences_created_by_idx
  on public.management_alert_preferences(created_by);
