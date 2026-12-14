-- Enertool v2, migration 12 (Phase 3): deals and proposals from the news, spend view.

-- Extraction v2: funding rounds and energy deals (hyperscalers and infrastructure
-- developers securing power). Admin only, like the rest of item_extractions.
alter table public.item_extractions
  add column kind text check (kind in ('funding_round', 'energy_deal', 'other')),
  add column buyer text,
  add column buyer_is_hyperscaler_or_infra boolean,
  add column deal_type text,
  add column mw numeric(12, 2) check (mw is null or mw >= 0),
  add column term_years numeric(5, 1) check (term_years is null or term_years >= 0),
  add column technology text,
  add column sector text check (sector in ('energy', 'tech', 'other'));

-- Deals tab: two kinds. Growth rounds (>= $100M) and energy deals (PPAs, offtakes, stakes).
alter table public.deals
  add column kind text not null default 'funding' check (kind in ('funding', 'energy')),
  add column sector text check (sector in ('energy', 'tech')),
  add column buyer text,
  add column deal_type text,
  add column mw numeric(12, 2) check (mw is null or mw >= 0),
  add column term_years numeric(5, 1) check (term_years is null or term_years >= 0),
  add column technology text;
grant select (kind, sector, buyer, deal_type, mw, term_years, technology) on public.deals to anon;

-- Why a company was proposed (admin only: no anon grant).
alter table public.companies add column proposal_reason text;

-- Tech companies from growth rounds.
alter table public.companies drop constraint companies_category_check;
alter table public.companies add constraint companies_category_check check (category in (
  'geothermal', 'nuclear', 'fusion', 'long duration storage', 'thermal storage', 'home storage and VPP',
  'batteries and materials', 'solar', 'wind', 'hydrogen and fuels', 'renewable developer and IPP',
  'grid hardware', 'grid software', 'energy software', 'data center developer', 'power equipment',
  'compute and chips', 'AI and software', 'other'));

-- Spend by Pacific day, provider and stage, aggregated in SQL (API reads cap at 1,000 rows).
-- security_invoker: the caller's RLS on llm_calls applies (owner read only); anon has no grant.
create view public.llm_spend_daily with (security_invoker = true) as
select
  (created_at at time zone 'America/Los_Angeles')::date as day,
  provider,
  stage,
  count(*)::int as calls,
  sum(cost_usd)::numeric(12, 6) as cost_usd
from public.llm_calls
group by 1, 2, 3;
revoke all on public.llm_spend_daily from anon;
grant select on public.llm_spend_daily to authenticated;
