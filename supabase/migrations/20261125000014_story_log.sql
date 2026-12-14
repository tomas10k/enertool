-- Story log (7 days, rolling): which stories the reader already read, so the daily
-- drops repeats from other outlets, keeps new facts as one line "Still developing",
-- decisions as full items and strong analysis as "Worth the read". Sunday ranks the
-- week's stories by coverage and picks the best read on each big one.
-- Global pipeline tables: the owner reads, only the service role writes. No anon.

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  -- What the reader has read so far (headlines and summaries shown), newest last.
  summary text not null,
  -- Entity tokens for the matching prefilter (src/lib/stories/match.ts).
  keys text[] not null default '{}',
  section text,
  first_seen date not null,
  last_seen date not null,
  created_at timestamptz not null default now()
);
create index stories_last_seen_idx on public.stories (last_seen);

create table public.story_items (
  id bigint generated always as identity primary key,
  story_id uuid not null references public.stories(id) on delete cascade,
  item_id uuid not null unique references public.items(id) on delete cascade,
  digest_date date not null,
  role text not null check (role in ('new', 'decision', 'developing', 'read', 'repeat')),
  piece_type text check (piece_type in ('news', 'analysis', 'opinion', 'explainer')),
  depth numeric,
  p_match numeric,
  p_new_fact numeric,
  p_decision numeric,
  outlet text,
  -- Shown in the digest (what the reader actually read).
  used boolean not null default false,
  headline text,
  line text,
  created_at timestamptz not null default now()
);
create index story_items_story_idx on public.story_items (story_id);
create index story_items_date_idx on public.story_items (digest_date);

alter table public.stories enable row level security;
alter table public.story_items enable row level security;
create policy stories_owner_read on public.stories for select to authenticated using ((select public.is_owner()));
create policy story_items_owner_read on public.story_items for select to authenticated using ((select public.is_owner()));
grant select on public.stories, public.story_items to authenticated;
