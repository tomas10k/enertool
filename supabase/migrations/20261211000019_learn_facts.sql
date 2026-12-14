-- Enertool v2, migration 19: the dated facts on Learn, Grid, Today.
-- A weekly job (scripts/learn-check.ts) compares live facts with the week's digests and
-- inserts proposals; the owner approves or dismisses them in Admin, Study.
-- Anon exposure changes here must match tests/exposure.test.ts.

create table public.learn_facts (
  id uuid primary key default gen_random_uuid(),
  lane text not null check (lane in ('pay', 'bring', 'flex', 'law')),
  sort_order int not null default 0,
  when_label text not null,
  who text not null,
  what text not null,
  source_label text,
  source_url text check (source_url is null or source_url ~ '^https?://'),
  -- live: shown. proposed: waiting for the owner. retired: replaced. dismissed: proposal rejected.
  status text not null default 'live' check (status in ('live', 'proposed', 'retired', 'dismissed')),
  replaces uuid references public.learn_facts (id) on delete set null,
  reason text,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learn_facts_status_idx on public.learn_facts (status, lane, sort_order);
create trigger learn_facts_updated_at before update on public.learn_facts
  for each row execute function public.set_updated_at();

alter table public.learn_facts enable row level security;
create policy learn_facts_owner_all on public.learn_facts for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

grant select (id, lane, sort_order, when_label, who, what, source_label, source_url, checked_at)
  on public.learn_facts to anon;
create policy learn_facts_public_read on public.learn_facts for select to anon using (status = 'live');

-- Seed: Grid 101 slide 26 (Nov 2026), plus the permitting law as signed.
insert into public.learn_facts (lane, sort_order, when_label, who, what, source_label, source_url) values
  ('pay', 1, 'Jan 2025', 'Georgia', 'Minimum bills for loads above 100 MW', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('pay', 2, 'Jun to Jul 2025', 'Texas, Ohio', 'Big loads pay upfront and accept cuts', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('pay', 3, 'Nov 2025', 'Virginia', 'Data centers get their own rate class and 14 year contracts', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('pay', 4, 'Jan 2026', 'PJM governors', 'Charge new plants to data centers', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('pay', 5, 'May to Aug 2026', '8 states', 'Pause or repeal data center tax breaks', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('bring', 1, 'Aug 2025', 'Louisiana', 'Entergy builds 2.3 GW of gas for Meta', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('bring', 2, 'Jan to Aug 2026', 'PJM', 'Proposes: bring your own supply or be cut first', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('bring', 3, 'Mar 2026', 'White House', 'Pledge to build, bring or buy power', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('bring', 4, 'Oct 2026', 'FERC', 'Rejects PJM''s requirement', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('flex', 1, 'Oct 2025', 'DOE', 'Asks FERC for rules on loads over 20 MW', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('flex', 2, 'Mar to Aug 2026', 'Google', 'Buys flexibility: 1 GW, plus home batteries', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('flex', 3, 'Jun 2026', 'FERC', 'Orders all six grid operators to fix their big load rules', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('flex', 4, 'Aug 2026', 'Texas', 'Audits a 474 GW queue, 90% data centers', 'Grid 101 deck (BERC, Nov 2026)', null),
  ('law', 1, 'Dec 2026', 'BAAJA', 'Trump signs the Bipartisan American Affordability and Jobs Act: faster permits for every kind of power project, with high voltage lines the biggest winner', 'The New York Times', 'https://nytimes.com/2026/12/03/climate/trump-sign-baaja-clean-energy.html'),
  ('law', 2, 'Dec 2026', 'BAAJA', 'The law makes data centers pay for the grid upgrades they need', 'Ballard Spahr', 'https://ballardspahr.com/insights/alerts-and-articles/2026/12/baaja-congress-sends-sweeping-permitting-overhaul-to-presidents-desk');
