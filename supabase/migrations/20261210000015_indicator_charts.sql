-- Enertool v2, migration 15: readable home indicators (Phase 4a).
--   * a power panel (6 day ahead hubs, one table card) beside the market cards
--   * 1Y low and high (range bar) and a one line explainer per indicator
--   * intraday points for the 1D chart (rolling, pruned by the update job)
--   * anon may read the chart history of visible indicators (date and value only)
--   * scheduler.dispatch_workflow learns the indicators job (cron entries: migration 17)
-- Additive only: the 4 new hubs start hidden, so the live page is unchanged until the new code ships.
-- Anon exposure changes here must match tests/exposure.test.ts.

alter table public.indicators
  add column panel text not null default 'market' check (panel in ('market', 'power')),
  add column region text,
  add column low_1y numeric,
  add column high_1y numeric,
  add column explainer text;
grant select (panel, region, low_1y, high_1y, explainer) on public.indicators to anon;

-- Power hubs: day ahead, 24 hour average, $/MWh. ERCOT North and PJM West move into the panel.
insert into public.indicators (slug, label, code, value_prefix, unit, decimals, change_unit, source, sort_order, panel, region, visible) values
  ('caiso_np15',   'CAISO NP15',    'NP15',  '$', '/MWh', 2, '%', 'GridStatus, CAISO day ahead TH_NP15_GEN-APND, daily average', 20, 'power', 'N. California', false),
  ('miso_indiana', 'MISO Indiana',  'INDY',  '$', '/MWh', 2, '%', 'GridStatus, MISO day ahead INDIANA.HUB, daily average',       23, 'power', 'Midwest', false),
  ('nyiso_zone_j', 'NYISO Zone J',  'NYC',   '$', '/MWh', 2, '%', 'GridStatus, NYISO day ahead N.Y.C., daily average',           24, 'power', 'New York City', false),
  ('isone_mass',   'ISO New England', 'MASS', '$', '/MWh', 2, '%', 'GridStatus, ISO New England day ahead .H.INTERNAL_HUB, daily average', 25, 'power', 'New England', false)
on conflict (slug) do nothing;
update public.indicators set panel = 'power', region = 'Dallas, Texas', sort_order = 21,
  source = 'GridStatus, ERCOT day ahead HB_NORTH, daily average (ERCOT API fallback)' where slug = 'ercot_north';
update public.indicators set panel = 'power', region = 'Mid Atlantic', sort_order = 22,
  source = 'GridStatus, PJM day ahead WESTERN HUB, daily average' where slug = 'pjm_west';

-- Market cards, in reading order: S&P, USD/MXN, EUR/USD, 10Y, then gas and Brent.
update public.indicators set sort_order = 1, source = 'Twelve Data SPX (FRED SP500 fallback)' where slug = 'sp500';
update public.indicators set sort_order = 2, source = 'Twelve Data USD/MXN (ECB cross rate fallback)' where slug = 'usd_mxn';
update public.indicators set sort_order = 3, source = 'Twelve Data EUR/USD (ECB reference rate fallback)' where slug = 'eur_usd';
update public.indicators set sort_order = 4 where slug = 'us10y';
update public.indicators set sort_order = 5 where slug = 'henry_hub';
update public.indicators set sort_order = 6 where slug = 'brent';

-- Intraday points for the 1D chart: 15 minute bars (markets), hourly day ahead (power).
create table public.indicator_intraday (
  slug text not null references public.indicators (slug) on delete cascade,
  ts timestamptz not null,
  value numeric not null,
  primary key (slug, ts)
);
alter table public.indicator_intraday enable row level security;
create policy indicator_intraday_owner_read on public.indicator_intraday for select to authenticated
  using ((select public.is_owner()));

-- Public chart history: date and value of visible indicators only.
grant select (slug, obs_date, value) on public.indicator_values to anon;
create policy indicator_values_public_read on public.indicator_values for select to anon
  using (exists (select 1 from public.indicators i where i.slug = indicator_values.slug and i.visible));
grant select (slug, ts, value) on public.indicator_intraday to anon;
create policy indicator_intraday_public_read on public.indicator_intraday for select to anon
  using (exists (select 1 from public.indicators i where i.slug = indicator_intraday.slug and i.visible));

-- Scheduler: add the indicators job (indicators.yml takes only `trigger`).
create or replace function scheduler.dispatch_workflow(job text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  request_id bigint;
  workflow text;
  inputs jsonb;
begin
  if job in ('daily', 'weekly') then
    workflow := 'daily.yml';
    inputs := jsonb_build_object('job', job, 'trigger', 'scheduler');
  elsif job = 'indicators' then
    workflow := 'indicators.yml';
    inputs := jsonb_build_object('trigger', 'scheduler');
  else
    raise exception 'unknown job %', job;
  end if;
  select decrypted_secret into token from vault.decrypted_secrets where name = 'github_dispatch_token';
  if token is null then
    raise warning 'scheduler: github_dispatch_token is not set in Vault';
    return null;
  end if;
  select net.http_post(
    url := 'https://api.github.com/repos/tomas10k/enertool/actions/workflows/' || workflow || '/dispatches',
    body := jsonb_build_object('ref', 'main', 'inputs', inputs),
    headers := jsonb_build_object(
      'Accept', 'application/vnd.github+json',
      'Authorization', 'Bearer ' || token,
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'enertool-scheduler',
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 10000
  ) into request_id;
  return request_id;
end;
$$;
revoke all on function scheduler.dispatch_workflow(text) from public, anon, authenticated;

-- One line on what each number means (back of the card; editable in Admin, never overwritten by the job).
update public.indicators set explainer = 'Value of the 500 largest US companies, weighted by size. The level alone says little; its place in the 1Y range and its 1M move show how open risk capital is, which sets the pace of growth rounds and IPOs.' where slug = 'sp500';
update public.indicators set explainer = 'Pesos per US dollar. Higher means a weaker peso: US equipment and dollar debt cost more in Mexico, while Mexican labor and power get cheaper for companies nearshoring there.' where slug = 'usd_mxn';
update public.indicators set explainer = 'US dollars per euro. Higher means a stronger euro: European buyers pay less for US LNG, chips and turbines priced in dollars.' where slug = 'eur_usd';
update public.indicators set explainer = 'The benchmark cost of long term money. Solar, storage and data centers are mostly debt financed, so a higher yield makes them costlier to build. For scale: under 1% in 2020, around 4% to 5% since late 2023.' where slug = 'us10y';
update public.indicators set explainer = 'US benchmark gas price at Henry Hub, Louisiana, per million BTU. Gas plants set the price of power in most US hours, so this feeds straight into the hub prices beside it.' where slug = 'henry_hub';
update public.indicators set explainer = 'Global benchmark crude, per barrel. Oil barely touches US power prices, but it moves inflation, interest rates and LNG contracts indexed to it.' where slug = 'brent';
