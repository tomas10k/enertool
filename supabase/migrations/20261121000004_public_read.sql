-- Enertool v2, migration 4: public site.
-- Anonymous visitors may read a small, explicit set of rows and columns:
--   companies  approved rows, public columns only
--   digests    published rows (published_at set), no user_id or check_report
--   sources    enabled rows, no feed URL or sender address
--   deals      visible rows (new table, written by the pipeline in Phase 3)
-- Everything else stays private (migration 3 revoked all anon table privileges).
-- tests/rls.test.ts holds the same list as an exposure matrix; change both together.

alter table public.digests add column published_at timestamptz;
create index digests_published_idx on public.digests (published_at desc) where published_at is not null;

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  company text not null,
  company_id uuid references public.companies (id) on delete set null,
  amount_usd numeric(16, 2) check (amount_usd is null or amount_usd >= 0),
  round text,
  investors text[] not null default '{}',
  announced_on date not null,
  source_name text,
  source_url text,
  item_id uuid references public.items (id) on delete set null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index deals_announced_idx on public.deals (announced_on desc);
create unique index deals_item_company_key on public.deals (item_id, company) where item_id is not null;
create trigger deals_updated_at before update on public.deals
  for each row execute function public.set_updated_at();
alter table public.deals enable row level security;
create policy deals_owner_all on public.deals for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- Column limited grants: anon can never select columns outside these lists.
grant select (id, slug, name, website, logo_url, category, what_they_do, how_it_works, status, created_at, updated_at)
  on public.companies to anon;
grant select (id, kind, digest_date, markdown, word_count, published_at)
  on public.digests to anon;
grant select (id, slug, name, homepage, kind, language, default_region, enabled)
  on public.sources to anon;
grant select (id, company, company_id, amount_usd, round, investors, announced_on, source_name, source_url, hidden, created_at)
  on public.deals to anon;

-- Row filters for anon.
create policy companies_public_read on public.companies for select to anon using (status = 'approved');
create policy digests_public_read on public.digests for select to anon using (published_at is not null);
create policy sources_public_read on public.sources for select to anon using (enabled);
create policy deals_public_read on public.deals for select to anon using (not hidden);
