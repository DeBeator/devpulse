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

# Create Supabase-compatible auth schema, roles (anon, authenticated, service_role), and auth.uid() stub
$PSQL <<'SQL'
create role authenticated noinherit login;
create role anon noinherit login;
create role service_role noinherit login bypassrls;
create schema if not exists auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create or replace function auth.uid() returns uuid as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$ language sql stable;
grant usage on schema public to authenticated, anon, service_role;
grant usage on schema auth to authenticated, anon, service_role;
SQL

# Apply every migration in order
for f in supabase/migrations/*.sql; do
  echo "Applying $f..."
  $PSQL -f "$f" >/dev/null
done

# Grant table privileges as Supabase does by default (RLS + function REVOKE must block attacks)
$PSQL <<'SQL'
grant select, insert, update, delete on all tables in schema public to authenticated, anon, service_role;
SQL

# Test RLS isolation AND User B / anon attack suite
$PSQL <<'SQL'
do $$
declare
  user_a uuid := '11111111-1111-1111-1111-111111111111';
  user_b uuid := '22222222-2222-2222-2222-222222222222';
  repo_a uuid;
  scan_a uuid;
  cnt integer;
  claimed_id uuid;
begin
  -- Create two users (triggers handle_new_user -> profiles)
  insert into auth.users (id, email, raw_user_meta_data)
  values
    (user_a, 'a@example.com', '{"full_name": "Alice"}'::jsonb),
    (user_b, 'b@example.com', '{"full_name": "Bob"}'::jsonb);

  -- Create github_accounts, installation, repo, and data owned by User A (as service_role / postgres)
  insert into public.github_accounts (user_id, github_id, github_login)
  values
    (user_a, 10001, 'alice'),
    (user_b, 10002, 'bob');

  insert into public.github_installations (user_id, installation_id, account_login, account_type)
  values (user_a, 99001, 'alice', 'User');

  insert into public.repositories (user_id, github_id, installation_id, name, full_name, html_url)
  values (user_a, 1001, 99001, 'repo-a', 'alice/repo-a', 'https://github.com/alice/repo-a')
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

  -- =====================================================
  -- ANON ATTACKS (simulating browser with anon key, unauthenticated)
  -- =====================================================
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;

  select count(*) into cnt from public.repositories;
  if cnt <> 0 then raise exception 'ANON FAIL: anon read repositories'; end if;

  select count(*) into cnt from public.github_installations;
  if cnt <> 0 then raise exception 'ANON FAIL: anon read github_installations'; end if;

  begin
    insert into public.github_installations (user_id, installation_id, account_login)
    values (user_b, 99001, 'alice');
    raise exception 'ANON FAIL: anon inserted github_installations';
  exception when insufficient_privilege then end;

  begin
    perform * from public.claim_next_sync_job('anon-attacker', 180);
    raise exception 'ANON FAIL: anon executed claim_next_sync_job';
  exception when insufficient_privilege then end;

  -- =====================================================
  -- USER B ATTACKS (authenticated as User B via anon key + JWT)
  -- =====================================================
  reset role;
  perform set_config('request.jwt.claim.sub', user_b::text, true);
  set local role authenticated;

  -- Verify ZERO rows visible from User A across every table
  select count(*) into cnt from public.github_installations where installation_id = 99001;
  if cnt <> 0 then raise exception 'RLS FAIL: User B read github_installations'; end if;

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

  -- Attack: User B tries to forge or spoof a github_accounts row from browser
  begin
    insert into public.github_accounts (user_id, github_id, github_login)
    values (user_b, 99999, 'alice');
    raise exception 'ATTACK FAIL: User B inserted into github_accounts';
  exception when insufficient_privilege then end;

  update public.github_accounts set github_login = 'alice', github_id = 10001 where user_id = user_b;
  get diagnostics cnt = row_count;
  if cnt <> 0 then raise exception 'ATTACK FAIL: User B updated own github_accounts from browser'; end if;

  -- Attack: User B tries to edit profiles.email from browser (to redirect digests)
  begin
    update public.profiles set email = 'victim@example.com' where id = user_b;
    raise exception 'ATTACK FAIL: User B modified profiles.email from browser';
  exception when insufficient_privilege then end;

  -- Verify User B CAN still update non-email profile fields like full_name
  update public.profiles set full_name = 'Bob Updated' where id = user_b;

  -- Attack: User B tries to forge a github_installations row with User A's installation_id
  begin
    insert into public.github_installations (user_id, installation_id, account_login)
    values (user_b, 99001, 'alice');
    raise exception 'ATTACK FAIL: User B forged github_installations row';
  exception when insufficient_privilege then end;

  -- Attack: User B tries to insert a repository directly from browser
  begin
    insert into public.repositories (user_id, github_id, installation_id, name, full_name, html_url)
    values (user_b, 1001, 99001, 'repo-a', 'alice/repo-a', 'https://github.com/alice/repo-a');
    raise exception 'ATTACK FAIL: User B inserted into repositories';
  exception when insufficient_privilege then end;

  -- Attack: User B tries to insert into sync_jobs directly from browser
  begin
    insert into public.sync_jobs (repository_id, status)
    values (repo_a, 'pending');
    raise exception 'ATTACK FAIL: User B inserted into sync_jobs';
  exception when insufficient_privilege then end;

  -- Attack: User B tries to insert into commits, security_scans, security_findings, health_scores, insights
  begin
    insert into public.commits (repository_id, sha, message, committed_at)
    values (repo_a, 'forged', 'evil', now());
    raise exception 'ATTACK FAIL: User B inserted into commits';
  exception when insufficient_privilege then end;

  begin
    insert into public.security_scans (repository_id, status)
    values (repo_a, 'completed');
    raise exception 'ATTACK FAIL: User B inserted into security_scans';
  exception when insufficient_privilege then end;

  begin
    insert into public.security_findings (scan_id, repository_id, file_path, secret_type, severity)
    values (scan_a, repo_a, 'fake.ts', 'api_key', 'critical');
    raise exception 'ATTACK FAIL: User B inserted into security_findings';
  exception when insufficient_privilege then end;

  begin
    insert into public.health_scores (repository_id, overall, activity, pull_requests, issues, security, releases, contributors, documentation)
    values (repo_a, 10, 10, 10, 10, 10, 10, 10, 10);
    raise exception 'ATTACK FAIL: User B inserted into health_scores';
  exception when insufficient_privilege then end;

  begin
    insert into public.insights (repository_id, severity, category, title, description)
    values (repo_a, 'critical', 'activity', 'forged', 'evil');
    raise exception 'ATTACK FAIL: User B inserted into insights';
  exception when insufficient_privilege then end;

  -- Attack: User B tries to update User A's security_findings
  update public.security_findings set status = 'dismissed' where repository_id = repo_a;
  get diagnostics cnt = row_count;
  if cnt <> 0 then raise exception 'ATTACK FAIL: User B updated User A security_findings'; end if;

  -- Attack: User B tries to execute claim_next_sync_job RPC
  begin
    perform * from public.claim_next_sync_job('user-b-attacker', 180);
    raise exception 'ATTACK FAIL: User B executed claim_next_sync_job';
  exception when insufficient_privilege then end;

  -- =====================================================
  -- USER A LEGITIMATE READS + LOCKED-DOWN BROWSER WRITES
  -- =====================================================
  reset role;
  perform set_config('request.jwt.claim.sub', user_a::text, true);
  set local role authenticated;

  select count(*) into cnt from public.security_findings where repository_id = repo_a;
  if cnt <> 1 then raise exception 'RLS FAIL: User A cannot read own security_findings'; end if;

  select count(*) into cnt from public.github_installations where user_id = user_a;
  if cnt <> 1 then raise exception 'RLS FAIL: User A cannot read own github_installations'; end if;

  -- Verify even User A cannot bypass server-side checks to write repositories directly from browser
  begin
    insert into public.repositories (user_id, github_id, installation_id, name, full_name, html_url)
    values (user_a, 9999, 99001, 'forged', 'alice/forged', 'https://github.com/alice/forged');
    raise exception 'LOCKDOWN FAIL: authenticated user inserted directly into repositories';
  exception when insufficient_privilege then end;

  -- =====================================================
  -- SERVICE_ROLE CAN EXECUTE claim_next_sync_job
  -- =====================================================
  reset role;
  set local role service_role;

  select id into claimed_id from public.claim_next_sync_job('legit-worker', 180);
  if claimed_id is null then
    raise exception 'SERVICE_ROLE FAIL: service_role could not claim pending sync job';
  end if;

  raise notice 'ALL MIGRATION, RLS ISOLATION, LOCKDOWN, AND RPC ATTACK CHECKS PASSED!';
end $$;
SQL
