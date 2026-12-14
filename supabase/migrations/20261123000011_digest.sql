-- Enertool v2, migration 11: digest content, trial flag, podcasts, quality tables.

alter table public.digests
  add column content jsonb,
  add column trial boolean not null default false,
  add column email_id text;
grant select (content) on public.digests to anon;

alter table public.sources add column is_podcast boolean not null default false;
grant select (is_podcast) on public.sources to anon;

-- Sonnet blind relabels of a 5% sample of Jev labels (spec section 11).
create table public.label_checks (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  run_id uuid references public.runs (id) on delete set null,
  jev_section text not null,
  jev_relevance real not null,
  check_section text not null,
  check_relevance real not null,
  agree boolean not null,
  model text not null,
  created_at timestamptz not null default now()
);
alter table public.label_checks enable row level security;
create policy label_checks_owner_read on public.label_checks for select to authenticated using ((select public.is_owner()));

-- Saved days for the golden day eval (selected candidates + labels, as the writer saw them).
create table public.golden_days (
  day date primary key,
  input jsonb not null,
  digest jsonb,
  note text,
  created_at timestamptz not null default now()
);
alter table public.golden_days enable row level security;
create policy golden_days_owner_read on public.golden_days for select to authenticated using ((select public.is_owner()));
