-- Enertool v2, migration 5: site appearance, home indicators, uploaded logos, asset storage.
-- Anon exposure changes here must match tests/exposure.test.ts.

-- Singleton appearance settings (palette chosen in Admin; one background per tab).
create table public.site_settings (
  id boolean primary key default true check (id),
  palette text not null default 'verdant'
    check (palette in ('verdant', 'cedar', 'cyanotype', 'mineral', 'quartz')),
  backgrounds jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values (true);
create trigger site_settings_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();
alter table public.site_settings enable row level security;
create policy site_settings_owner_all on public.site_settings for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
grant select (id, palette, backgrounds, updated_at) on public.site_settings to anon;
create policy site_settings_public_read on public.site_settings for select to anon using (true);

-- Home page market indicators. Values start empty: filled by hand or by the Phase 1 job.
create table public.indicators (
  slug text primary key,
  label text not null,
  code text not null,
  value_prefix text not null default '',
  unit text not null default '',
  decimals int not null default 2 check (decimals between 0 and 6),
  value numeric,
  change_value numeric,
  change_unit text not null default '%' check (change_unit in ('%', 'bp')),
  as_of date,
  source text,
  sort_order int not null default 0,
  visible boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger indicators_updated_at before update on public.indicators
  for each row execute function public.set_updated_at();
alter table public.indicators enable row level security;
create policy indicators_owner_all on public.indicators for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
grant select (slug, label, code, value_prefix, unit, decimals, value, change_value, change_unit, as_of, sort_order, visible)
  on public.indicators to anon;
create policy indicators_public_read on public.indicators for select to anon using (visible);

insert into public.indicators (slug, label, code, value_prefix, unit, decimals, change_unit, source, sort_order) values
  ('sp500',       'S&P 500',      'SPX',     '',  '',       2, '%',  'FRED SP500',        1),
  ('us10y',       'US 10Y Yield', 'UST',     '',  '%',      2, 'bp', 'FRED DGS10',        2),
  ('henry_hub',   'Natural Gas',  'HH',      '$', '/MMBtu', 2, '%',  'EIA RNGWHHD',       3),
  ('brent',       'Brent Crude',  'BRENT',   '$', '/bbl',   2, '%',  'EIA RBRTE',         4),
  ('ercot_north', 'Power',        'ERCOT N', '$', '/MWh',   2, '%',  'ERCOT North Hub',   5),
  ('pjm_west',    'Power',        'PJM W',   '$', '/MWh',   2, '%',  'PJM Western Hub',   6),
  ('usd_mxn',     'USD/MXN',      'FIX',     '',  '',       4, '%',  'Banxico FIX',       7),
  ('eur_usd',     'EUR/USD',      'ECB',     '',  '',       4, '%',  'ECB reference',     8);

-- Uploaded logo override (Brandfetch is used when this is null).
alter table public.companies add column logo_path text;
revoke select (logo_url) on public.companies from anon;
alter table public.companies drop column logo_url;
grant select (logo_path) on public.companies to anon;

-- Public asset storage: anyone can read; only the owner can write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-assets', 'public-assets', true, 8388608,
        array['image/jpeg', 'image/webp', 'image/png', 'image/svg+xml'])
on conflict (id) do nothing;

create policy public_assets_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'public-assets' and (select public.is_owner()));
create policy public_assets_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'public-assets' and (select public.is_owner()))
  with check (bucket_id = 'public-assets' and (select public.is_owner()));
create policy public_assets_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'public-assets' and (select public.is_owner()));
