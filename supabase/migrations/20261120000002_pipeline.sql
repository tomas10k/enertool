-- Enertool v2, migration 2: pipeline tables (global, written by jobs with the service role).
-- Owner can read everything here; sources is also owner editable (on/off toggle in Admin).

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  kind text not null check (kind in ('rss', 'email')),
  url text,                      -- feed URL for rss; null for email
  sender_match text,             -- From address or domain for email sources
  homepage text,
  language text not null default 'en' check (language in ('en', 'es')),
  default_region text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'rss' and url is not null) or (kind = 'email' and sender_match is not null))
);
create trigger sources_updated_at before update on public.sources
  for each row execute function public.set_updated_at();

-- One row per pipeline run. unique (kind, run_date) is the daily run guard.
create table public.runs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('daily', 'weekly')),
  run_date date not null,         -- Pacific calendar date
  status text not null default 'running'
    check (status in ('running', 'succeeded', 'failed', 'partial', 'skipped')),
  trigger text not null default 'schedule' check (trigger in ('schedule', 'manual')),
  checkpoint jsonb not null default '{}',
  stats jsonb not null default '{}',
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (kind, run_date)
);

create table public.raw_messages (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources (id) on delete set null,
  run_id uuid references public.runs (id) on delete set null,
  gmail_message_id text not null unique,
  received_at timestamptz not null,
  from_address text,
  subject text,
  body_text text,
  content_hash text not null,
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources (id) on delete set null,
  raw_message_id uuid references public.raw_messages (id) on delete cascade,
  run_id uuid references public.runs (id) on delete set null,
  canonical_url text,
  title text not null,
  excerpt text,
  body_text text,
  language text not null default 'en' check (language in ('en', 'es')),
  published_at timestamptz,
  content_hash text not null,
  created_at timestamptz not null default now()
);
create unique index items_canonical_url_key on public.items (canonical_url) where canonical_url is not null;
create unique index items_content_hash_key on public.items (content_hash);
create index items_run_id_idx on public.items (run_id);

-- Jev labels (probabilities 0 to 1 for yes/no questions, as Jev returns them).
create table public.item_labels (
  item_id uuid primary key references public.items (id) on delete cascade,
  run_id uuid references public.runs (id) on delete set null,
  model text not null,
  prompt_version text not null,
  section text not null,
  section_confidence real,
  relevance real not null check (relevance between 0 and 1),
  p_funding_round real not null check (p_funding_round between 0 and 1),
  p_series_a_or_later real not null check (p_series_a_or_later between 0 and 1),
  p_over_50m real not null check (p_over_50m between 0 and 1),
  p_notable_small_deal real not null check (p_notable_small_deal between 0 and 1),
  p_ai_infrastructure real not null check (p_ai_infrastructure between 0 and 1),
  raw jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.item_extractions (
  item_id uuid primary key references public.items (id) on delete cascade,
  run_id uuid references public.runs (id) on delete set null,
  model text not null,
  prompt_version text not null,
  company text,
  amount_usd numeric(16, 2),
  round text,
  investors text[] not null default '{}',
  website text,
  key_facts jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table public.dead_letters (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.runs (id) on delete set null,
  stage text not null,
  item_id uuid references public.items (id) on delete cascade,
  payload jsonb not null default '{}',
  error text not null,
  attempts int not null default 1,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index dead_letters_open_idx on public.dead_letters (created_at) where resolved_at is null;

-- Cost ledger: every model call writes one row.
create table public.llm_calls (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.runs (id) on delete set null,
  stage text not null,
  provider text not null check (provider in ('jev', 'claude')),
  model text not null,
  prompt_version text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_read_tokens int not null default 0,
  cache_write_tokens int not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  status text not null check (status in ('ok', 'error', 'refusal', 'incomplete', 'retry')),
  latency_ms int,
  error text,
  created_at timestamptz not null default now()
);
create index llm_calls_provider_created_idx on public.llm_calls (provider, created_at);

-- RLS: enable everywhere, owner read, service role writes.
do $$
declare t text;
begin
  foreach t in array array['sources', 'runs', 'raw_messages', 'items', 'item_labels',
                           'item_extractions', 'dead_letters', 'llm_calls'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select public.is_owner()))',
      t || '_owner_read', t);
  end loop;
end $$;

create policy sources_owner_update on public.sources for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
create policy dead_letters_owner_update on public.dead_letters for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
