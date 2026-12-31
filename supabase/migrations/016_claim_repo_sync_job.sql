-- Migration 016: Targeted repository job claiming for faster interactive syncs
-- Security model:
--   - Revokes EXECUTE on claim_next_sync_job from PUBLIC, anon, and authenticated.
--   - Grants EXECUTE to service_role ONLY (matching migration 011).

CREATE INDEX IF NOT EXISTS idx_sync_jobs_repo_active
  ON public.sync_jobs(repository_id, status, next_run_at)
  WHERE status IN ('pending', 'running');

-- Replace the 2-argument function with an optional-parameter version that
-- prioritizes (or restricts to) a specific repository while keeping atomic
-- FOR UPDATE SKIP LOCKED locking.
DROP FUNCTION IF EXISTS public.claim_next_sync_job(text, integer);

CREATE OR REPLACE FUNCTION public.claim_next_sync_job(
  p_worker_id text,
  p_lock_timeout_seconds integer DEFAULT 120,
  p_repository_id uuid DEFAULT NULL,
  p_only_repository boolean DEFAULT false
)
RETURNS SETOF public.sync_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_job_id uuid;
BEGIN
  SELECT id INTO v_job_id
  FROM public.sync_jobs
  WHERE (
    (status = 'pending' AND next_run_at <= now())
    OR (
      status = 'running'
      AND locked_at IS NOT NULL
      AND locked_at < now() - make_interval(secs => p_lock_timeout_seconds)
    )
  )
  AND (
    NOT p_only_repository
    OR p_repository_id IS NULL
    OR repository_id = p_repository_id
  )
  ORDER BY
    CASE WHEN p_repository_id IS NOT NULL AND repository_id = p_repository_id THEN 0 ELSE 1 END ASC,
    next_run_at ASC,
    created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF v_job_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  UPDATE public.sync_jobs
  SET
    status = 'running',
    locked_at = now(),
    locked_by = p_worker_id,
    started_at = COALESCE(started_at, now()),
    attempts = attempts + 1,
    updated_at = now()
  WHERE id = v_job_id
  RETURNING *;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_next_sync_job(text, integer, uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_next_sync_job(text, integer, uuid, boolean) FROM anon;
REVOKE ALL ON FUNCTION public.claim_next_sync_job(text, integer, uuid, boolean) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.claim_next_sync_job(text, integer, uuid, boolean) TO service_role;
