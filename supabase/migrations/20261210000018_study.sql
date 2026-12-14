-- Enertool v2, migration 18: Study (Phase 4b).
-- One review queue for questions, companies and concepts, scheduled with ts-fsrs in code.
-- Replaces the empty SM 2 era tables from migration 3 (cards, reviews, quiz_attempts):
-- a review points straight at its item, so no separate cards table.
-- Anon exposure changes here must match tests/exposure.test.ts.

drop table public.quiz_attempts;
drop table public.reviews;
drop table public.cards;

-- Questions: the seed (content/study/questions.csv, imported by npm run study:import)
-- and the daily news questions (origin 'news', written by the pipeline).
create table public.study_questions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  topic text not null,
  subtopic text,
  mode text not null default 'drill' check (mode in ('drill', 'scenario')),
  layer text check (layer in ('role', 'name', 'why', 'fact')),
  difficulty smallint check (difficulty between 1 and 3),
  prompt text not null,
  answer text not null,
  distractors text[] not null check (cardinality(distractors) = 3),
  explanation text,
  source text,
  variant_group text,
  recall_ok boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'approved', 'retired')),
  origin text not null default 'seed' check (origin in ('seed', 'news')),
  news_date date,
  expires_on date,
  flagged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index study_questions_news_idx on public.study_questions (news_date desc) where origin = 'news';
create trigger study_questions_updated_at before update on public.study_questions
  for each row execute function public.set_updated_at();

-- Concepts hold the glossary and the storage technology cards (name → summary).
alter table public.concepts
  add column topic text,
  add column examples text,
  add column source text,
  add column status text not null default 'draft' check (status in ('draft', 'approved', 'retired'));

-- Spaced repetition state per user and item. `card` is the ts-fsrs card as JSON;
-- the columns beside it are copies for queries (due cards, leeches, mastery).
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('question', 'company', 'concept')),
  item_id uuid not null,
  card jsonb not null,
  due_at timestamptz not null,
  stability real not null default 0,
  state smallint not null default 0,
  reps int not null default 0,
  lapses int not null default 0,
  last_reviewed_at timestamptz,
  unique (user_id, item_type, item_id)
);
create index reviews_due_idx on public.reviews (user_id, due_at);

-- Every answer: streaks, daily counts and the Admin view of what is hard.
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('question', 'company', 'concept')),
  item_id uuid not null,
  mode text not null check (mode in ('choice', 'recall', 'spot')),
  is_correct boolean not null,
  rating smallint check (rating between 1 and 4),
  ms_to_answer int,
  answered_at timestamptz not null default now()
);
create index quiz_attempts_user_time_idx on public.quiz_attempts (user_id, answered_at);

-- RLS: user owned tables follow migration 3; questions are owner edited content.
do $$
declare t text;
begin
  foreach t in array array['reviews', 'quiz_attempts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (user_id = (select auth.uid()) and (select public.is_owner()))
         with check (user_id = (select auth.uid()) and (select public.is_owner()))',
      t || '_owner_all', t);
  end loop;
end $$;
alter table public.study_questions enable row level security;
create policy study_questions_owner_all on public.study_questions for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- Public Study page: approved, unflagged, unexpired questions and approved concepts.
grant select (id, code, topic, subtopic, mode, layer, difficulty, prompt, answer, distractors, explanation,
  source, variant_group, recall_ok, origin, news_date, expires_on)
  on public.study_questions to anon;
create policy study_questions_public_read on public.study_questions for select to anon
  using (status = 'approved' and flagged_at is null and (expires_on is null or expires_on >= current_date));

grant select (id, slug, name, summary, memory_hook, topic, examples, source)
  on public.concepts to anon;
create policy concepts_public_read on public.concepts for select to anon using (status = 'approved');
