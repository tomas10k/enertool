-- Enertool v2, migration 17: switch the home indicators to the new sources.
-- Applied once the GridStatus and Twelve Data keys were verified (2026-12-10).
-- Anon exposure changes here must match tests/exposure.test.ts.

-- S&P days FRED has not posted yet are estimated from SPY; the card marks them "est.".
alter table public.indicators add column is_estimate boolean not null default false;
grant select (is_estimate) on public.indicators to anon;

-- SPP joins the power panel (7 hubs: every US ISO market).
insert into public.indicators (slug, label, code, value_prefix, unit, decimals, change_unit, source, sort_order, panel, region) values
  ('spp_south', 'SPP South', 'SPP', '$', '/MWh', 2, '%', 'GridStatus, SPP day ahead SPPSOUTH_HUB, daily average', 26, 'power', 'Plains')
on conflict (slug) do nothing;
update public.indicators set source = 'Twelve Data SPY moves on FRED SP500 closes (estimate until FRED posts)' where slug = 'sp500';

-- PJM West switches from EIA real time peak to day ahead 24 hour average: drop the old
-- series so changes and charts never mix the two (the job backfills a year).
delete from public.indicator_values where slug = 'pjm_west';
update public.indicators set value = null, as_of = null, change_value = null, change_1w = null, change_1m = null, change_1y = null
  where slug = 'pjm_west';

-- ISO overview (power card, second page): load, net load and largest source per ISO from
-- EIA's hourly grid monitor; the price column comes from the ISO's hub in `indicators`.
create table public.grid_overview (
  iso text primary key,
  label text not null,
  respondent text not null,
  hub_slug text references public.indicators (slug),
  sort_order int not null default 0,
  load_mw numeric,
  net_load_mw numeric,
  main_source text,
  mix jsonb,
  period timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.grid_overview enable row level security;
create policy grid_overview_owner_read on public.grid_overview for select to authenticated
  using ((select public.is_owner()));
grant select (iso, label, hub_slug, sort_order, load_mw, net_load_mw, main_source, mix, period) on public.grid_overview to anon;
create policy grid_overview_public_read on public.grid_overview for select to anon using (true);
insert into public.grid_overview (iso, label, respondent, hub_slug, sort_order) values
  ('ercot', 'ERCOT', 'ERCO', 'ercot_north', 1),
  ('pjm', 'PJM', 'PJM', 'pjm_west', 2),
  ('caiso', 'CAISO', 'CISO', 'caiso_np15', 3),
  ('spp', 'SPP', 'SWPP', 'spp_south', 4),
  ('miso', 'MISO', 'MISO', 'miso_indiana', 5),
  ('nyiso', 'NYISO', 'NYIS', 'nyiso_zone_j', 6),
  ('isone', 'ISO New England', 'ISNE', 'isone_mass', 7);

-- Show the 4 new hubs (hidden in migration 15 until their data exists).
update public.indicators set visible = true where slug in ('caiso_np15', 'miso_indiana', 'nyiso_zone_j', 'isone_mass');

-- Weekdays, two triggers per slot cover PST and PDT (runs are idempotent upserts):
--   morning 13:30 and 14:30 UTC (6:30 PT): overnight FX, FRED, tomorrow's power
--   afternoon 20:45 and 21:45 UTC (1:45 PT): S&P close and today's intraday session
select cron.schedule('enertool-indicators-1330', '30 13 * * 1-5', $$ select scheduler.dispatch_workflow('indicators') $$);
select cron.schedule('enertool-indicators-1430', '30 14 * * 1-5', $$ select scheduler.dispatch_workflow('indicators') $$);
select cron.schedule('enertool-indicators-2045', '45 20 * * 1-5', $$ select scheduler.dispatch_workflow('indicators') $$);
select cron.schedule('enertool-indicators-2145', '45 21 * * 1-5', $$ select scheduler.dispatch_workflow('indicators') $$);
