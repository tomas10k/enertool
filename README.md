# Enertool

**A daily intelligence system for energy, climate tech and AI infrastructure.** Every weekday morning it reads a few hundred stories from newsletters and news feeds, sorts them with a classification model, writes a 1,500 word brief in the style of a New York Times newsletter, fact checks it, emails it and publishes it. Around that brief it keeps a tracker of the companies that matter, a feed of the deals that move money and power, live market indicators, and a spaced repetition study tool for learning how the US grid works.

Live at **[enertool.app](https://enertool.app)**. Built by Tomas Diez Canedo.

![Home: market and power indicators](docs/images/home.jpg)

---

## What it does

| Page | What you see | How it is made |
| --- | --- | --- |
| **Home** | S&P 500, USD/MXN, EUR/USD, US 10 year yield, Henry Hub gas, Brent, and next day power prices at 7 US hubs, plus a grid overview for each grid operator (load, net load, top fuel). Tap a card for its 1 year chart and an explainer. | A scheduled job pulls Twelve Data, FRED, ECB, GridStatus and EIA twice a weekday; FRED and ECB are automatic fallbacks. |
| **News** | Every daily brief and Sunday roundup, in full, each item linked to its original article. | The pipeline below. |
| **Companies** | About 230 growth stage companies across fusion, nuclear, geothermal, storage, batteries, developers, hydrogen, grid and AI compute: what they do, how it works, valuation, last round. | Imported from a private market data screen, then researched by Claude with web search; new companies are proposed from the news every day. |
| **Deals** | Growth rounds of $100M or more, and power deals (PPAs, offtakes, stakes) by hyperscalers and infrastructure developers. | Extracted from each day's news, deduplicated and matched to tracked companies. |
| **Study** | A spaced repetition drill, plus visual Learn pages on the grid, storage and the players. | See [Study](#study-learn-then-recall). |

![News: every brief, in full](docs/images/news.jpg)
![Companies](docs/images/companies.jpg)
![Deals from the news](docs/images/deals.jpg)

---

## How the daily brief is made

```mermaid
flowchart LR
  A[Gmail newsletters<br/>RSS feeds<br/>podcasts] --> B[Ingest<br/>resolve tracking links<br/>dedupe]
  B --> C[Sort<br/>Jev labels each story:<br/>section, relevance]
  C --> D[Select<br/>must cover stories,<br/>caps per publisher]
  D --> E[Story log<br/>new, update, or<br/>already read?]
  E --> F[Write<br/>Claude Sonnet]
  F --> G[Check<br/>coverage, facts,<br/>style; one retry]
  G --> H[Email + publish<br/>Resend, /news]
  H --> I[After the send<br/>deals, company proposals,<br/>study facts]
```

- **Runs itself.** Supabase `pg_cron` dispatches a GitHub Actions workflow at 7:00 PT on weekdays; GitHub's own cron is a backup. A guard makes sure each day sends exactly once, inside its time window. Sunday runs a weekly roundup instead.
- **Collectively exhaustive.** Any story that is highly relevant or covered by 3 or more outlets must be written up, folded into another item, or explicitly dropped. The check step enforces this, and a failed check gets one rewrite.
- **Never repeats itself.** A 7 day story log decides whether each candidate is new, a development of something already read (it goes to "Still developing"), or a repeat (dropped).
- **Structured outputs everywhere.** Every model call returns typed JSON validated with Zod, handles refusals and truncation, uses prompt caching, and is logged with its cost. A typical daily brief costs about $0.50 in model calls.
- **Untrusted input stays data.** Newsletter and article text can never change instructions or permissions; prompts say so, and code validates every field the models return.
- **Regression tests for writing.** A golden set of past days can be rerun against a new prompt version before it ships (`npm run golden`).

### Models

| Job | Model |
| --- | --- |
| Sort every story (section, relevance, story matching) | Jev (TypeSafe), typed decisions only |
| Extract facts and deals, propose companies, check Learn facts | Claude Haiku 5.5 |
| Write the brief, research companies, spot check labels | Claude Sonnet 5.5 |

---

## Study: learn, then recall

Built for retention, not feature count. Learn pages come first (visual, every fact sourced), then a drill that schedules each card with FSRS, the algorithm behind modern spaced repetition.

![Practice: a scenario card, with the session's progress and streak](docs/images/study-practice.jpg)

- **Practice.** New cards start as multiple choice; once a card is stable for 10 days it switches to recall (no options, then rate yourself). A wrong answer counts as Again, right but unsure as Hard, right and sure as Good. Every answer links to the Learn section that teaches it, and every Learn section ends with "Quiz me on this".
- **Grid.** The power chain (generation, transmission, wholesale, distribution, retail) colored by who owns and who regulates each link; six steps of history from Edison to today; the four market models; a "check in" grid to test yourself; who owns what at the 7 biggest utilities and power producers; the bottlenecks; and the rules changing right now.
- **Storage.** The duck curve, MW vs MWh as a pipe and a tank, a ladder of 9 technologies by hours of storage (pick a job and see what fits), and how each one charges and discharges, with who builds it and its sources.
- **Players.** A swarm chart of the leading companies in each space, positioned by valuation.
- **Stays current.** The "Today" facts live in the database. Every Sunday a check compares them with the week's briefs and proposes updates, each citing a link from a brief; nothing goes live until the owner approves it.
- **Public, but personal.** Anyone can practice; only the owner's progress is saved.

![The power chain: who owns and who regulates each link](docs/images/grid-chain.jpg)
![Grid history](docs/images/grid-history.jpg)
![Four market models](docs/images/grid-models.jpg)
![Check in: guess each cell, then tap it](docs/images/grid-checkin.jpg)
![Who owns what](docs/images/grid-owners.jpg)
![Storage: duck curve, units and the duration ladder](docs/images/storage-ladder.jpg)
![How each storage technology works](docs/images/storage-techs.jpg)
![The players: leaders in each space, by valuation](docs/images/players.jpg)

---

## The private admin hub

`/admin` is behind Google sign in, and only one email address is allowed in. It is where the owner runs the system:

| Page | What it does |
| --- | --- |
| **Digests** | Every brief with its check report, the repeats the story log handled, and an unpublish switch. |
| **Proposals** | Companies the pipeline found in the news, with researched cards, to approve or reject. Approving links their deals. |
| **Companies, Deals, Sources, Indicators** | Edit anything by hand: descriptions, logos (upload overrides the default), hidden deals, feeds and newsletter senders, indicator explainers. |
| **Spend** | Model spend per day and per provider, credit left with each provider, a budget and an alert. |
| **Health** | Every pipeline run: what was ingested, sorted, written and sent, failures, and unknown newsletter senders. |
| **Study** | Proposed updates to the Learn facts (approve or dismiss), flagged questions, and "leeches", cards missed 4 or more times. |
| **Appearance** | The site palette and the background photo for each tab. |

![Admin hub](docs/images/admin-hub.jpg)

<table>
  <tr>
    <td width="58%"><img src="docs/images/proposals.jpg" alt="Proposals: companies found in the news, researched and waiting for approval"></td>
    <td width="42%"><img src="docs/images/spend.jpg" alt="Spend: credit, spend to date and cost per stage"></td>
  </tr>
</table>

![Health: every pipeline run, stage by stage](docs/images/health.jpg)
![Study admin: proposed Learn fact updates to approve or dismiss](docs/images/admin-study.jpg)

---

## Architecture

- **App:** Next.js 16 (App Router, Cache Components), React 19, Tailwind 4, shadcn/ui, TypeScript strict, Zod 4. Hosted on Vercel.
- **Data:** Supabase Postgres. Row level security on every table; a test fails the build if a table lacks it.
- **Jobs:** Node TypeScript scripts in GitHub Actions (daily brief, Sunday roundup, indicators twice a weekday), started by Supabase `pg_cron`.
- **Email:** Resend. Publisher wordmarks come from Wikimedia Commons, stored in Supabase Storage.

### Security model

- **Public visitors** read only what is meant to be public, through column limited grants: approved companies, published briefs, enabled sources, visible deals, approved study content. A test (`tests/exposure.test.ts`) holds the exact list of public columns, so any change to it is a deliberate decision.
- **The owner** signs in with Google (PKCE). The allowed email is checked three times: in the OAuth callback, in the request proxy, and in `verifyOwner()`, which every admin page, route and server action calls.
- **The service role key** is used only by the jobs, never by the web app.
- **A live check** (`npm run check:rls`) seeds fixtures and confirms, against the real database, that anonymous users see only what they should.

### Repository layout

```
src/app/(public)/    public pages: home, news, companies, deals, sources, study
src/app/(admin)/     the admin hub (owner only)
src/lib/             pure, tested logic: ingest, sort, digest, deals, stories, study, indicators
src/config/          models and pricing, reader profile defaults, environment schemas
scripts/             jobs and pipeline stages (run with Node type stripping)
supabase/migrations/ schema, row level security and grants
content/study/       question and concept decks (CSV)
tests/               Vitest: 190+ tests, including RLS and public exposure audits
```

### Quality gate

`npm run check` (lint, typecheck, tests) then `next build` runs locally, in CI and on every Vercel deploy.

---

## Running it

This repository is shared so people can read how Enertool works. Running your own copy needs your own accounts (Supabase, Anthropic, TypeSafe, Resend, Google OAuth, Gmail API and the market data APIs); see `.env.example` for the full list.

```bash
npm install
cp .env.example .env.local   # fill in your own keys
supabase db push             # apply the schema
npm run dev
```

## License

All rights reserved. The code is public to read and learn from; it is not licensed for reuse.
