-- Enertool v2, migration 9: company tracker fields (PitchBook import + news updates).
-- Public: tracker facts. Admin only: identity_flag, description_status (review notes).

alter table public.companies
  add column pitchbook_name text,
  add column pitchbook_industry text,
  add column hq_location text,
  add column country text,
  add column valuation_usd_m numeric(14, 2) check (valuation_usd_m is null or valuation_usd_m >= 0),
  add column valuation_source text,
  add column valuation_as_of date,
  add column last_round_type text,
  add column last_round_date date,
  add column last_round_amount_usd numeric(16, 2) check (last_round_amount_usd is null or last_round_amount_usd >= 0),
  add column total_raised_usd numeric(16, 2) check (total_raised_usd is null or total_raised_usd >= 0),
  add column identity_flag text,
  add column description_status text not null default 'edited' check (description_status in ('ai', 'edited', 'missing'));

-- Descriptions arrive progressively: allow empty ones until enrichment fills them.
alter table public.companies alter column what_they_do drop not null;
alter table public.companies alter column how_it_works drop not null;

-- Wider category list for the tracker (old values stay valid).
alter table public.companies drop constraint companies_category_check;
alter table public.companies add constraint companies_category_check check (category in (
  'geothermal', 'nuclear', 'fusion', 'long duration storage', 'thermal storage', 'home storage and VPP',
  'batteries and materials', 'solar', 'wind', 'hydrogen and fuels', 'renewable developer and IPP',
  'grid hardware', 'grid software', 'energy software', 'data center developer', 'power equipment',
  'compute and chips', 'other'));

create index companies_country_idx on public.companies (country);
create index companies_valuation_idx on public.companies (valuation_usd_m desc nulls last);

grant select (pitchbook_name, pitchbook_industry, hq_location, country, valuation_usd_m, valuation_source, valuation_as_of,
              last_round_type, last_round_date, last_round_amount_usd, total_raised_usd)
  on public.companies to anon;
