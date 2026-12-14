-- Enertool v2, migration 1: owner helper, settings, budgets.
-- RLS model (see CLAUDE.md):
--   * Every table has RLS enabled.
--   * User owned tables have user_id and are readable and writable only by that
--     user, and only if that user is the registered owner.
--   * Global pipeline tables have no user_id; the owner may read them, and only
--     the service role (jobs) writes them. The service role bypasses RLS.

create extension if not exists pgcrypto;

-- One row: the single allowlisted user. Written by scripts/setup-owner.ts.
create table public.app_owner (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_owner enable row level security;
-- No policies: invisible to anon and authenticated; is_owner() reads it as definer.

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_owner o where o.user_id = (select auth.uid()));
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Reader profile, watchlist, word budgets, thresholds. One row per user.
create table public.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reader_profile jsonb not null,
  watchlist text[] not null default '{}',
  word_budgets jsonb not null,
  thresholds jsonb not null,
  hyphen_allowlist text[] not null default '{}',
  digest_recipient text not null,
  timezone text not null default 'America/Los_Angeles',
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();
create policy settings_owner_all on public.settings for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_owner()))
  with check (user_id = (select auth.uid()) and (select public.is_owner()));

-- Credit loaded per provider (entered manually in Admin Spend).
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('jev', 'claude')),
  credit_loaded_usd numeric(12, 2) not null default 0 check (credit_loaded_usd >= 0),
  alert_threshold_usd numeric(12, 2) not null default 5 check (alert_threshold_usd >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);
alter table public.budgets enable row level security;
create trigger budgets_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();
create policy budgets_owner_all on public.budgets for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_owner()))
  with check (user_id = (select auth.uid()) and (select public.is_owner()));
