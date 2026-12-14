-- Enertool v2, migration 3: digests, study content (companies, grid, concepts, cards), learning.

create table public.digests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  run_id uuid references public.runs (id) on delete set null,
  kind text not null check (kind in ('daily', 'weekly')),
  digest_date date not null,
  markdown text not null,
  word_count int not null default 0,
  check_report jsonb not null default '{}',
  has_warning boolean not null default false,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, kind, digest_date)
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  website text,
  logo_url text,
  category text not null check (category in (
    'geothermal', 'nuclear', 'long duration storage', 'home storage and VPP', 'solar', 'wind',
    'grid hardware', 'grid software', 'data center developer', 'power equipment',
    'compute and chips', 'other')),
  what_they_do text not null,
  how_it_works text not null,
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'rejected')),
  source_item_id uuid references public.items (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

create table public.grid_entities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  type text not null check (type in ('ISO or RTO', 'market', 'utility', 'regulator', 'operator', 'concept')),
  country text not null default 'US' check (country in ('US', 'MX', 'ES', 'EU')),
  role text not null,
  footprint_text text,
  map_layer_id text,
  structure text check (structure in ('vertically integrated', 'restructured with retail choice', 'n/a')),
  market_design text check (market_design in ('energy only', 'capacity market', 'n/a')),
  oversight text,
  compares_to text,
  competencies text,
  memory_hook text,
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger grid_entities_updated_at before update on public.grid_entities
  for each row execute function public.set_updated_at();

create table public.concepts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  summary text not null,
  memory_hook text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger concepts_updated_at before update on public.concepts
  for each row execute function public.set_updated_at();

-- A card points at exactly one company, grid entity or concept.
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  deck text not null check (deck in ('companies', 'grid', 'concepts')),
  company_id uuid references public.companies (id) on delete cascade,
  grid_entity_id uuid references public.grid_entities (id) on delete cascade,
  concept_id uuid references public.concepts (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(company_id, grid_entity_id, concept_id) = 1),
  check ((deck = 'companies') = (company_id is not null)),
  check ((deck = 'grid') = (grid_entity_id is not null)),
  check ((deck = 'concepts') = (concept_id is not null))
);

-- Spaced repetition state per user and card (schedule computed in code).
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id uuid not null references public.cards (id) on delete cascade,
  ease real not null default 2.5,
  interval_days int not null default 0,
  repetitions int not null default 0,
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  unique (user_id, card_id)
);
create index reviews_due_idx on public.reviews (user_id, due_at);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id uuid references public.cards (id) on delete set null,
  mode text not null check (mode in ('multiple_choice', 'match_category', 'map_tap', 'true_false', 'warmup')),
  is_correct boolean not null,
  answered_at timestamptz not null default now()
);
create index quiz_attempts_user_time_idx on public.quiz_attempts (user_id, answered_at);

-- RLS
do $$
declare t text;
begin
  -- User owned: full access to own rows, owner only.
  foreach t in array array['digests', 'reviews', 'quiz_attempts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (user_id = (select auth.uid()) and (select public.is_owner()))
         with check (user_id = (select auth.uid()) and (select public.is_owner()))',
      t || '_owner_all', t);
  end loop;
  -- Shared content: owner reads and edits (approve, edit, reject in Admin).
  foreach t in array array['companies', 'grid_entities', 'concepts', 'cards'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using ((select public.is_owner())) with check ((select public.is_owner()))',
      t || '_owner_all', t);
  end loop;
end $$;

-- Defense in depth: the anon role never touches app tables, even if a policy is added by mistake.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
