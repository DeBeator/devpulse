#!/usr/bin/env bash
set -euo pipefail

PG_BIN=$(dirname "$(ls -d /usr/lib/postgresql/*/bin/initdb | sort -V | tail -n1)")
TMP_DIR=$(mktemp -d /tmp/devpulse-pg-test.XXXXXX)
PORT=55432

cleanup() {
  if [ -f "$TMP_DIR/data/postmaster.pid" ]; then
    "$PG_BIN/pg_ctl" -D "$TMP_DIR/data" -m immediate stop >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

"$PG_BIN/initdb" -D "$TMP_DIR/data" -A trust -U postgres --no-locale --encoding=UTF8 >/dev/null
"$PG_BIN/pg_ctl" -D "$TMP_DIR/data" -l "$TMP_DIR/pg.log" -o "-k $TMP_DIR -p $PORT -h 127.0.0.1" start >/dev/null

PSQL="$PG_BIN/psql -h 127.0.0.1 -p $PORT -U postgres -v ON_ERROR_STOP=1"

# Create Supabase-compatible auth schema, roles, and auth.uid() stub
$PSQL <<'SQL'
create role authenticated noinherit login;
create role anon noinherit login;
create schema if not exists auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create or replace function auth.uid() returns uuid as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$ language sql stable;
grant usage on schema public to authenticated, anon;
grant usage on schema auth to authenticated, anon;
SQL

# Apply every migration in order
for f in supabase/migrations/*.sql; do
  echo "Applying $f..."
  $PSQL -f "$f" >/dev/null
done

# Grant table privileges to authenticated role (as Supabase does by default)
$PSQL <<'SQL'
grant select, insert, update, delete on all tables in schema public to authenticated;
SQL

# Test RLS isolation: User A vs User B across all core tables
$PSQL <<'SQL'
do $$
declare
  user_a uuid := '11111111-1111-1111-1111-111111111111';
  user_b uuid := '22222222-2222-2222-2222-222222222222';
  repo_a uuid;
  scan_a uuid;
  cnt integer;
begin
  -- Create two users (triggers handle_new_user -> profiles)
  insert into auth.users (id, email, raw_user_meta_data)
  values
    (user_a, 'a@example.com', '{"full_name": "Alice"}'::jsonb),
    (user_b, 'b@example.com', '{"full_name": "Bob"}'::jsonb);

  -- Create repo + data owned by User A
  insert into public.repositories (user_id, github_id, name, full_name, html_url)
  values (user_a, 1001, 'repo-a', 'alice/repo-a', 'https://github.com/alice/repo-a')
  returning id into repo_a;

  insert into public.commits (repository_id, sha, message, committed_at)
  values (repo_a, 'abc123', 'init', now());

  insert into public.pull_requests (repository_id, github_id, number, title, state, opened_at)
  values (repo_a, 2001, 1, 'PR 1', 'open', now());

  insert into public.issues (repository_id, github_id, number, title, state, opened_at)
  values (repo_a, 3001, 1, 'Issue 1', 'open', now());

  insert into public.releases (repository_id, github_id, tag_name, published_at)
  values (repo_a, 4001, 'v1.0.0', now());

  insert into public.contributors (repository_id, github_login, contributions)
  values (repo_a, 'alice', 10);

  insert into public.health_scores (repository_id, overall, activity, pull_requests, issues, security, releases, contributors, documentation)
  values (repo_a, 85, 90, 80, 85, null, 80, 80, 80);

  insert into public.insights (repository_id, severity, category, title, description)
  values (repo_a, 'warning', 'issues', 'Stale issue', 'Open > 30d');

  insert into public.security_scans (repository_id, status, files_scanned, findings_count)
  values (repo_a, 'completed', 10, 1)
  returning id into scan_a;

  insert into public.security_findings (scan_id, repository_id, file_path, line_number, secret_type, severity, status)
  values (scan_a, repo_a, 'src/config.ts', 12, 'api_key', 'critical', 'open');

  insert into public.sync_jobs (repository_id, status)
  values (repo_a, 'pending');

  insert into public.webhook_events (repository_id, event_type, github_delivery_id)
  values (repo_a, 'push', 'delivery-1');

  -- Switch to User B (authenticated role) and verify ZERO rows visible from User A
  perform set_config('request.jwt.claim.sub', user_b::text, true);
  set local role authenticated;

  select count(*) into cnt from public.repositories where id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read repositories'; end if;

  select count(*) into cnt from public.commits where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read commits'; end if;

  select count(*) into cnt from public.pull_requests where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read pull_requests'; end if;

  select count(*) into cnt from public.issues where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read issues'; end if;

  select count(*) into cnt from public.releases where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read releases'; end if;

  select count(*) into cnt from public.contributors where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read contributors'; end if;

  select count(*) into cnt from public.health_scores where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read health_scores'; end if;

  select count(*) into cnt from public.insights where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read insights'; end if;

  select count(*) into cnt from public.security_scans where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read security_scans'; end if;

  select count(*) into cnt from public.security_findings where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read security_findings'; end if;

  select count(*) into cnt from public.sync_jobs where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read sync_jobs'; end if;

  select count(*) into cnt from public.webhook_events where repository_id = repo_a;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read webhook_events'; end if;

  -- Verify User B cannot insert into User A's repo
  begin
    insert into public.health_scores (repository_id, overall, activity, pull_requests, issues, security, releases, contributors, documentation)
    values (repo_a, 10, 10, 10, 10, 10, 10, 10, 10);
    raise exception 'RLS FAIL: User B inserted into User A health_scores';
  exception when insufficient_privilege then
    -- expected
  end;

  -- Verify User B cannot update User A's findings
  update public.security_findings set status = 'dismissed' where repository_id = repo_a;
  get diagnostics cnt = row_count;
  if cnt <> 0 then raise exception 'RLS FAIL: User B updated User A security_findings'; end if;

  -- Switch to User A and verify User A CAN read & write their own data
  perform set_config('request.jwt.claim.sub', user_a::text, true);

  select count(*) into cnt from public.security_findings where repository_id = repo_a;
  if cnt <> 1 then raise exception 'RLS FAIL: User A cannot read own security_findings'; end if;

  update public.security_findings set status = 'resolved' where repository_id = repo_a;
  get diagnostics cnt = row_count;
  if cnt <> 1 then raise exception 'RLS FAIL: User A cannot update own security_findings'; end if;

  insert into public.health_scores (repository_id, overall, activity, pull_requests, issues, security, releases, contributors, documentation)
  values (repo_a, 90, 90, 90, 90, 100, 90, 90, 80);

  raise notice 'ALL MIGRATION AND RLS ISOLATION CHECKS PASSED!';
end $$;
SQL
