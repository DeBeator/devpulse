-- Phase 2: Complete idempotent schema & strict ownership RLS across all tables.
-- Safe to run on both a fresh database and an existing hand-patched database.

-- =====================
-- SCHEMA CORRECTIONS
-- =====================

-- Allow health_scores.security to be NULL when a repo has never been scanned
alter table public.health_scores
  alter column security drop not null;

-- Track README existence and sync errors on repositories
alter table public.repositories
  add column if not exists has_readme boolean not null default false,
  add column if not exists sync_error text;

-- Allow 'queued' status on repositories.sync_status
do $$
declare
  constraint_name text;
begin
  select c.conname into constraint_name
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'repositories'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%sync_status%';

  if constraint_name is not null then
    execute format('alter table public.repositories drop constraint %I', constraint_name);
  end if;
end $$;

alter table public.repositories
  add constraint repositories_sync_status_check
  check (sync_status in ('pending', 'queued', 'syncing', 'synced', 'error'));

-- Track scan coverage caps on security_scans
alter table public.security_scans
  add column if not exists is_capped boolean not null default false,
  add column if not exists cap_reason text;

-- Remove source-line preview storage from security_findings
alter table public.security_findings
  drop column if exists preview;

-- Harden handle_new_user trigger function
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = '';

-- =====================
-- COMPLETE OWNERSHIP RLS
-- =====================

-- Profiles
alter table public.profiles enable row level security;

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can delete own profile" on public.profiles;
create policy "Users can delete own profile"
  on public.profiles for delete
  using (auth.uid() = id);

-- GitHub accounts
alter table public.github_accounts enable row level security;

drop policy if exists "Users can delete own github account" on public.github_accounts;
create policy "Users can delete own github account"
  on public.github_accounts for delete
  using (auth.uid() = user_id);

-- Health scores (was missing INSERT and DELETE)
alter table public.health_scores enable row level security;

drop policy if exists "Users can insert health scores for own repositories" on public.health_scores;
create policy "Users can insert health scores for own repositories"
  on public.health_scores for insert
  with check (
    exists (
      select 1 from public.repositories r
      where r.id = health_scores.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete health scores for own repositories" on public.health_scores;
create policy "Users can delete health scores for own repositories"
  on public.health_scores for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = health_scores.repository_id
      and r.user_id = auth.uid()
    )
  );

-- Security scans (was missing SELECT and DELETE)
alter table public.security_scans enable row level security;

drop policy if exists "Users can view security scans for own repositories" on public.security_scans;
create policy "Users can view security scans for own repositories"
  on public.security_scans for select
  using (
    exists (
      select 1 from public.repositories r
      where r.id = security_scans.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete security scans for own repositories" on public.security_scans;
create policy "Users can delete security scans for own repositories"
  on public.security_scans for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = security_scans.repository_id
      and r.user_id = auth.uid()
    )
  );

-- Security findings (was missing SELECT, UPDATE, DELETE)
alter table public.security_findings enable row level security;

drop policy if exists "Users can view security findings for own repositories" on public.security_findings;
create policy "Users can view security findings for own repositories"
  on public.security_findings for select
  using (
    exists (
      select 1 from public.repositories r
      where r.id = security_findings.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update security findings for own repositories" on public.security_findings;
create policy "Users can update security findings for own repositories"
  on public.security_findings for update
  using (
    exists (
      select 1 from public.repositories r
      where r.id = security_findings.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete security findings for own repositories" on public.security_findings;
create policy "Users can delete security findings for own repositories"
  on public.security_findings for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = security_findings.repository_id
      and r.user_id = auth.uid()
    )
  );

-- Insights (add DELETE)
drop policy if exists "Users can delete insights for own repositories" on public.insights;
create policy "Users can delete insights for own repositories"
  on public.insights for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = insights.repository_id
      and r.user_id = auth.uid()
    )
  );

-- Sync jobs (add INSERT, UPDATE, DELETE)
alter table public.sync_jobs enable row level security;

drop policy if exists "Users can insert sync jobs for own repositories" on public.sync_jobs;
create policy "Users can insert sync jobs for own repositories"
  on public.sync_jobs for insert
  with check (
    exists (
      select 1 from public.repositories r
      where r.id = sync_jobs.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update sync jobs for own repositories" on public.sync_jobs;
create policy "Users can update sync jobs for own repositories"
  on public.sync_jobs for update
  using (
    exists (
      select 1 from public.repositories r
      where r.id = sync_jobs.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete sync jobs for own repositories" on public.sync_jobs;
create policy "Users can delete sync jobs for own repositories"
  on public.sync_jobs for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = sync_jobs.repository_id
      and r.user_id = auth.uid()
    )
  );

-- Data tables DELETE policies for repository disconnect
drop policy if exists "Users can delete commits for own repositories" on public.commits;
create policy "Users can delete commits for own repositories"
  on public.commits for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = commits.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete pull requests for own repositories" on public.pull_requests;
create policy "Users can delete pull requests for own repositories"
  on public.pull_requests for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = pull_requests.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete issues for own repositories" on public.issues;
create policy "Users can delete issues for own repositories"
  on public.issues for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = issues.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete releases for own repositories" on public.releases;
create policy "Users can delete releases for own repositories"
  on public.releases for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = releases.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete contributors for own repositories" on public.contributors;
create policy "Users can delete contributors for own repositories"
  on public.contributors for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = contributors.repository_id
      and r.user_id = auth.uid()
    )
  );
