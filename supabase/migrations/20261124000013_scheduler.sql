-- Reliable start times for the daily and weekly jobs. GitHub's own cron is best
-- effort (it skipped every weekday trigger on 2026-11-24), so Supabase pg_cron asks
-- GitHub to start the workflow (workflow_dispatch with trigger=scheduler). The
-- workflow's guards still decide in Pacific time: scheduler runs are NOT forced,
-- so the 7:00 to 9:00 PT window and "once per day" still apply. GitHub's own cron
-- stays as a backup.
--
-- The GitHub token (fine grained, Actions read and write on this repo only) lives
-- in Vault as `github_dispatch_token`, set by `npm run scheduler:token`.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Not exposed through the API (config.toml exposes public and graphql_public only).
create schema if not exists scheduler;
revoke all on schema scheduler from public, anon, authenticated;

create or replace function scheduler.dispatch_workflow(job text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  request_id bigint;
begin
  if job not in ('daily', 'weekly') then
    raise exception 'unknown job %', job;
  end if;
  select decrypted_secret into token from vault.decrypted_secrets where name = 'github_dispatch_token';
  if token is null then
    raise warning 'scheduler: github_dispatch_token is not set in Vault';
    return null;
  end if;
  select net.http_post(
    url := 'https://api.github.com/repos/tomas10k/enertool/actions/workflows/daily.yml/dispatches',
    body := jsonb_build_object('ref', 'main', 'inputs', jsonb_build_object('job', job, 'trigger', 'scheduler')),
    headers := jsonb_build_object(
      'Accept', 'application/vnd.github+json',
      'Authorization', 'Bearer ' || token,
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'enertool-scheduler',
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 10000
  ) into request_id;
  return request_id;
end;
$$;
revoke all on function scheduler.dispatch_workflow(text) from public, anon, authenticated;

-- Owner tooling (service role only): store or rotate the token, send a test dispatch,
-- read the last GitHub responses. Never returns the token.
create or replace function public.set_github_dispatch_token(token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret_id uuid;
begin
  if token is null or length(token) < 20 or token ~ '\s' then
    raise exception 'that does not look like a GitHub token';
  end if;
  select id into secret_id from vault.secrets where name = 'github_dispatch_token';
  if secret_id is null then
    perform vault.create_secret(token, 'github_dispatch_token', 'GitHub fine grained token: Actions write on tomas10k/enertool');
  else
    perform vault.update_secret(secret_id, token);
  end if;
end;
$$;

create or replace function public.test_github_dispatch(job text default 'daily')
returns bigint
language sql
security definer
set search_path = ''
as $$ select scheduler.dispatch_workflow(job) $$;

create or replace function public.github_dispatch_responses(request_ids bigint[])
returns table (id bigint, status_code integer, error_msg text, body text)
language sql
security definer
set search_path = ''
as $$
  select r.id, r.status_code, r.error_msg, left(r.content, 300)
  from net._http_response r
  where r.id = any(request_ids)
$$;

revoke all on function public.set_github_dispatch_token(text) from public, anon, authenticated;
revoke all on function public.test_github_dispatch(text) from public, anon, authenticated;
revoke all on function public.github_dispatch_responses(bigint[]) from public, anon, authenticated;
grant execute on function public.set_github_dispatch_token(text) to service_role;
grant execute on function public.test_github_dispatch(text) to service_role;
grant execute on function public.github_dispatch_responses(bigint[]) to service_role;

-- pg_cron runs in UTC. Two triggers per job cover both PST and PDT; the one that
-- lands outside the PT window, or after a successful run, simply skips.
--   weekday daily: 14:05 UTC (7:05 PDT / 6:05 PST), 15:05 (8:05 PDT / 7:05 PST),
--                  15:35 (retry: 8:35 PDT / 7:35 PST)
--   Sunday weekly: 15:05 UTC (8:05 PDT / 7:05 PST), 16:05 (9:05 PDT / 8:05 PST),
--                  17:05 (retry: 10:05 PDT / 9:05 PST)
select cron.schedule('enertool-daily-1405', '5 14 * * 1-5', $$ select scheduler.dispatch_workflow('daily') $$);
select cron.schedule('enertool-daily-1505', '5 15 * * 1-5', $$ select scheduler.dispatch_workflow('daily') $$);
select cron.schedule('enertool-daily-1535', '35 15 * * 1-5', $$ select scheduler.dispatch_workflow('daily') $$);
select cron.schedule('enertool-weekly-1505', '5 15 * * 0', $$ select scheduler.dispatch_workflow('weekly') $$);
select cron.schedule('enertool-weekly-1605', '5 16 * * 0', $$ select scheduler.dispatch_workflow('weekly') $$);
select cron.schedule('enertool-weekly-1705', '5 17 * * 0', $$ select scheduler.dispatch_workflow('weekly') $$);
