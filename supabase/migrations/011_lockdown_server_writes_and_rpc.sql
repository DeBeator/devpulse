-- Phase 7 (security hardening):
-- 1. Remove browser/authenticated INSERT and UPDATE rights on server-managed tables
--    (github_installations, repositories, sync_jobs, synced data, security scans/findings,
--    health_scores, insights). All writes now run server-side via service_role after
--    explicit ownership verification.
-- 2. Revoke EXECUTE on claim_next_sync_job from PUBLIC, anon, and authenticated;
--    grant EXECUTE to service_role only.

-- =====================
-- DROP BROWSER INSERT/UPDATE POLICIES
-- =====================

-- github_installations
drop policy if exists "Users can insert own github installations" on public.github_installations;
drop policy if exists "Users can update own github installations" on public.github_installations;
drop policy if exists "Users can delete own github installations" on public.github_installations;

-- repositories
drop policy if exists "Users can insert own repositories" on public.repositories;
drop policy if exists "Users can update own repositories" on public.repositories;
drop policy if exists "Users can delete own repositories" on public.repositories;

-- sync_jobs
drop policy if exists "Users can insert sync jobs for own repositories" on public.sync_jobs;
drop policy if exists "Users can update sync jobs for own repositories" on public.sync_jobs;
drop policy if exists "Users can delete sync jobs for own repositories" on public.sync_jobs;

-- synced data tables
drop policy if exists "Users can insert commits for own repositories" on public.commits;
drop policy if exists "Users can update commits for own repositories" on public.commits;
drop policy if exists "Users can delete commits for own repositories" on public.commits;

drop policy if exists "Users can insert pull requests for own repositories" on public.pull_requests;
drop policy if exists "Users can update pull requests for own repositories" on public.pull_requests;
drop policy if exists "Users can delete pull requests for own repositories" on public.pull_requests;

drop policy if exists "Users can insert issues for own repositories" on public.issues;
drop policy if exists "Users can update issues for own repositories" on public.issues;
drop policy if exists "Users can delete issues for own repositories" on public.issues;

drop policy if exists "Users can insert releases for own repositories" on public.releases;
drop policy if exists "Users can update releases for own repositories" on public.releases;
drop policy if exists "Users can delete releases for own repositories" on public.releases;

drop policy if exists "Users can insert contributors for own repositories" on public.contributors;
drop policy if exists "Users can update contributors for own repositories" on public.contributors;
drop policy if exists "Users can delete contributors for own repositories" on public.contributors;

-- scan & derived tables
drop policy if exists "Users can insert security scans for own repositories" on public.security_scans;
drop policy if exists "Users can update security scans for own repositories" on public.security_scans;
drop policy if exists "Users can delete security scans for own repositories" on public.security_scans;

drop policy if exists "Users can insert security findings for own repositories" on public.security_findings;
drop policy if exists "Users can update security findings for own repositories" on public.security_findings;
drop policy if exists "Users can delete security findings for own repositories" on public.security_findings;

drop policy if exists "Users can insert health scores for own repositories" on public.health_scores;
drop policy if exists "Users can delete health scores for own repositories" on public.health_scores;

drop policy if exists "Users can insert insights for own repositories" on public.insights;
drop policy if exists "Users can update insights for own repositories" on public.insights;
drop policy if exists "Users can delete insights for own repositories" on public.insights;

-- =====================
-- LOCK DOWN claim_next_sync_job RPC
-- =====================
revoke all on function public.claim_next_sync_job(text, integer) from public;
revoke execute on function public.claim_next_sync_job(text, integer) from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_next_sync_job(text, integer) to service_role;
  end if;
end $$;
