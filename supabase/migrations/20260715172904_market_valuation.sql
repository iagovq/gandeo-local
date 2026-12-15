create table public.market_sources (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  base_url text not null,
  enabled boolean not null default true,
  last_success_at timestamptz null,
  last_error_at timestamptz null,
  last_error_message text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint market_sources_key_check check (key ~ '^[a-z0-9-]+$'),
  constraint market_sources_name_check check (length(trim(name)) > 0),
  constraint market_sources_base_url_check check (base_url ~ '^https://')
);

create table public.market_quotes (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.market_sources(id) on delete restrict,
  market_type text not null,
  market_name text not null,
  product_key text not null,
  product_label text not null,
  sex text null,
  classification text null,
  price numeric(12,4) not null check (price > 0),
  unit text not null,
  market_date date not null,
  captured_at timestamptz not null,
  previous_price numeric(12,4) null,
  variation numeric(12,4) null,
  source_url text not null,
  canonical boolean not null default false,
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint market_quotes_market_type_check check (market_type in ('carcass', 'rearing', 'feed')),
  constraint market_quotes_market_name_check check (length(trim(market_name)) > 0),
  constraint market_quotes_product_key_check check (product_key ~ '^[a-z0-9-]+$'),
  constraint market_quotes_product_label_check check (length(trim(product_label)) > 0),
  constraint market_quotes_sex_check check (sex is null or sex in ('male', 'female')),
  constraint market_quotes_classification_check check (classification is null or classification in ('R', 'U', 'lactating', 'weaned', 'average')),
  constraint market_quotes_unit_check check (unit in ('eur_per_carcass_kg', 'eur_per_head', 'eur_per_tonne')),
  constraint market_quotes_previous_price_check check (previous_price is null or previous_price > 0),
  constraint market_quotes_source_url_check check (source_url ~ '^https://'),
  constraint market_quotes_payload_check check (jsonb_typeof(raw_payload) = 'object'),
  constraint market_quotes_snapshot_unique unique nulls not distinct (
    source_id,
    market_type,
    market_name,
    product_key,
    sex,
    classification,
    market_date
  )
);

create table public.market_source_checks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.market_sources(id) on delete restrict,
  status text not null,
  items_received integer not null default 0,
  items_inserted integer not null default 0,
  error_message text null,
  checked_at timestamptz not null default now(),
  constraint market_source_checks_status_check check (status in ('ok', 'error')),
  constraint market_source_checks_received_check check (items_received >= 0),
  constraint market_source_checks_inserted_check check (items_inserted >= 0),
  constraint market_source_checks_error_check check (
    (status = 'ok' and error_message is null)
    or (status = 'error' and length(trim(error_message)) > 0)
  )
);

create table public.farm_market_settings (
  farm_id uuid primary key references public.farms(id) on delete cascade,
  default_carcass_yield_percent numeric(5,2) not null default 55,
  rubia_gallega_yield_percent numeric(5,2) not null default 60,
  default_carcass_classification text not null default 'R',
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint farm_market_settings_default_yield_check check (default_carcass_yield_percent between 40 and 70),
  constraint farm_market_settings_rubia_yield_check check (rubia_gallega_yield_percent between 40 and 70),
  constraint farm_market_settings_classification_check check (default_carcass_classification in ('R', 'U'))
);

create table public.animal_market_profiles (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal_id uuid not null,
  commercial_stage text not null,
  carcass_classification text null,
  carcass_yield_percent numeric(5,2) null,
  confirmed_by_user boolean not null default true check (confirmed_by_user),
  confirmed_by uuid not null references auth.users(id) on delete restrict,
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint animal_market_profiles_animal_farm_fk
    foreign key (animal_id, farm_id)
    references public.animals(id, farm_id)
    on delete cascade,
  constraint animal_market_profiles_unique unique (farm_id, animal_id),
  constraint animal_market_profiles_stage_check check (commercial_stage in ('rearing_lactating', 'rearing_weaned', 'carcass', 'unclassified')),
  constraint animal_market_profiles_classification_check check (carcass_classification is null or carcass_classification in ('R', 'U')),
  constraint animal_market_profiles_yield_check check (carcass_yield_percent is null or carcass_yield_percent between 40 and 70),
  constraint animal_market_profiles_stage_fields_check check (
    (commercial_stage = 'carcass' and carcass_classification in ('R', 'U'))
    or (commercial_stage <> 'carcass' and carcass_classification is null and carcass_yield_percent is null)
  )
);

create table public.feed_market_mappings (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  feed_product_id uuid not null,
  market_product_key text not null,
  confirmed_by uuid not null references auth.users(id) on delete restrict,
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feed_market_mappings_product_farm_fk
    foreign key (feed_product_id, farm_id)
    references public.feed_products(id, farm_id)
    on delete cascade,
  constraint feed_market_mappings_unique unique (farm_id, feed_product_id),
  constraint feed_market_mappings_product_key_check check (market_product_key ~ '^[a-z0-9-]+$')
);

create index market_quotes_latest_lookup_idx
on public.market_quotes(canonical, market_type, product_key, sex, classification, market_date desc);

create index market_quotes_history_idx
on public.market_quotes(market_type, market_name, product_key, market_date desc);

create index market_source_checks_latest_idx
on public.market_source_checks(source_id, checked_at desc);

create index animal_market_profiles_farm_idx
on public.animal_market_profiles(farm_id, updated_at desc);

create index feed_market_mappings_farm_idx
on public.feed_market_mappings(farm_id, updated_at desc);

create trigger market_sources_set_updated_at
before update on public.market_sources
for each row execute function public.set_updated_at();

create trigger farm_market_settings_set_updated_at
before update on public.farm_market_settings
for each row execute function public.set_updated_at();

create trigger animal_market_profiles_set_updated_at
before update on public.animal_market_profiles
for each row execute function public.set_updated_at();

create trigger feed_market_mappings_set_updated_at
before update on public.feed_market_mappings
for each row execute function public.set_updated_at();

alter table public.market_sources enable row level security;
alter table public.market_quotes enable row level security;
alter table public.market_source_checks enable row level security;
alter table public.farm_market_settings enable row level security;
alter table public.animal_market_profiles enable row level security;
alter table public.feed_market_mappings enable row level security;

revoke all on public.market_sources, public.market_quotes, public.market_source_checks from anon, authenticated, service_role;
revoke all on public.farm_market_settings, public.animal_market_profiles, public.feed_market_mappings from anon, authenticated, service_role;

grant select on public.market_sources, public.market_quotes, public.market_source_checks to authenticated;
revoke insert, update, delete on public.market_sources, public.market_quotes, public.market_source_checks from authenticated;

grant select, insert, update on public.market_sources to service_role;
grant select, insert on public.market_quotes, public.market_source_checks to service_role;
revoke update, delete on public.market_quotes, public.market_source_checks from service_role;

grant select, insert, update, delete on public.farm_market_settings, public.animal_market_profiles, public.feed_market_mappings to authenticated;
grant select, insert, update, delete on public.farm_market_settings, public.animal_market_profiles, public.feed_market_mappings to service_role;

create policy "Authenticated users can view market sources"
on public.market_sources for select to authenticated
using (true);

create policy "Authenticated users can view market quotes"
on public.market_quotes for select to authenticated
using (true);

create policy "Authenticated users can view market source checks"
on public.market_source_checks for select to authenticated
using (true);

create policy "Farm members can view market settings"
on public.farm_market_settings for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create market settings"
on public.farm_market_settings for insert to authenticated
with check (
  public.can_edit_farm(farm_id)
  and updated_by = (select auth.uid())
);

create policy "Farm editors can update market settings"
on public.farm_market_settings for update to authenticated
using (public.can_edit_farm(farm_id))
with check (
  public.can_edit_farm(farm_id)
  and updated_by = (select auth.uid())
);

create policy "Farm editors can delete market settings"
on public.farm_market_settings for delete to authenticated
using (public.can_edit_farm(farm_id));

create policy "Farm members can view animal market profiles"
on public.animal_market_profiles for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create animal market profiles"
on public.animal_market_profiles for insert to authenticated
with check (
  public.can_edit_farm(farm_id)
  and confirmed_by = (select auth.uid())
);

create policy "Farm editors can update animal market profiles"
on public.animal_market_profiles for update to authenticated
using (public.can_edit_farm(farm_id))
with check (
  public.can_edit_farm(farm_id)
  and confirmed_by = (select auth.uid())
);

create policy "Farm editors can delete animal market profiles"
on public.animal_market_profiles for delete to authenticated
using (public.can_edit_farm(farm_id));

create policy "Farm members can view feed market mappings"
on public.feed_market_mappings for select to authenticated
using (public.is_farm_member(farm_id));

create policy "Farm editors can create feed market mappings"
on public.feed_market_mappings for insert to authenticated
with check (
  public.can_edit_farm(farm_id)
  and confirmed_by = (select auth.uid())
);

create policy "Farm editors can update feed market mappings"
on public.feed_market_mappings for update to authenticated
using (public.can_edit_farm(farm_id))
with check (
  public.can_edit_farm(farm_id)
  and confirmed_by = (select auth.uid())
);

create policy "Farm editors can delete feed market mappings"
on public.feed_market_mappings for delete to authenticated
using (public.can_edit_farm(farm_id));

insert into public.market_sources (key, name, base_url, enabled)
values ('dixitega', 'Dixitega', 'https://dixitega.com', true)
on conflict (key) do update set
  name = excluded.name,
  base_url = excluded.base_url,
  enabled = excluded.enabled;
