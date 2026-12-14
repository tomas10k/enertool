-- Enertool v2, migration 10: daily indicator history and multi horizon changes.

create table public.indicator_values (
  slug text not null references public.indicators (slug) on delete cascade,
  obs_date date not null,
  value numeric not null,
  source text,
  created_at timestamptz not null default now(),
  primary key (slug, obs_date)
);
alter table public.indicator_values enable row level security;
create policy indicator_values_owner_read on public.indicator_values for select to authenticated
  using ((select public.is_owner()));

-- change_value stays the 1 day change; add 1 week, 1 month, 1 year (same unit: % or bp).
alter table public.indicators
  add column change_1w numeric,
  add column change_1m numeric,
  add column change_1y numeric;
grant select (change_1w, change_1m, change_1y) on public.indicators to anon;

update public.indicators set source = 'FRED SP500' where slug = 'sp500';
update public.indicators set source = 'FRED DGS10' where slug = 'us10y';
update public.indicators set source = 'FRED DHHNGSP (EIA, published weekly)' where slug = 'henry_hub';
update public.indicators set source = 'FRED DCOILBRENTEU (EIA, published weekly)' where slug = 'brent';
update public.indicators set source = 'ERCOT day ahead HB_NORTH, daily average' where slug = 'ercot_north';
update public.indicators set source = 'EIA (ICE PJM West real time peak, about 2 weeks lag)' where slug = 'pjm_west';
update public.indicators set source = 'ECB reference rates (EUR/MXN divided by EUR/USD)' where slug = 'usd_mxn';
update public.indicators set source = 'ECB reference rate' where slug = 'eur_usd';
