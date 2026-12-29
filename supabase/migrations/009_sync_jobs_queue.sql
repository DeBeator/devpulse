-- Phase 4: Reliable resumable job queue on sync_jobs with locking, retries, and backoff.

alter table public.sync_jobs
  add column if not exists job_type text not null default 'sync',
  add column if not exists attempts integer not null default 0,
  add column if not exists max_attempts integer not null default 5,
  add column if not exists next_run_at timestamptz not null default now(),
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by text,
  add column if not exists cursor jsonb not null default '{}'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sync_jobs_job_type_check'
  ) then
    alter table public.sync_jobs
      add constraint sync_jobs_job_type_check
      check (job_type in ('sync', 'scan'));
  end if;
end $$;

create index if not exists idx_sync_jobs_queue
  on public.sync_jobs(status, next_run_at)
  where status in ('pending', 'running');

drop trigger if exists handle_updated_at on public.sync_jobs;
create trigger handle_updated_at before update on public.sync_jobs
  for each row execute function public.handle_updated_at();

-- Atomic job claiming with FOR UPDATE SKIP LOCKED so two workers never run the same job twice.
-- Also reclaims stale locks if a previous worker crashed past lock_timeout_seconds.
create or replace function public.claim_next_sync_job(
  p_worker_id text,
  p_lock_timeout_seconds integer default 180
)
returns setof public.sync_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid;
begin
  select id into v_job_id
  from public.sync_jobs
  where (
    status = 'pending' and next_run_at <= now()
  ) or (
    status = 'running'
    and locked_at is not null
    and locked_at < now() - make_interval(secs => p_lock_timeout_seconds)
  )
  order by next_run_at asc, created_at asc
  limit 1
  for update skip locked;

  if v_job_id is null then
    return;
  end if;

  return query
  update public.sync_jobs
  set
    status = 'running',
    locked_at = now(),
    locked_by = p_worker_id,
    started_at = coalesce(started_at, now()),
    attempts = attempts + 1,
    updated_at = now()
  where id = v_job_id
  returning *;
end;
$$;
