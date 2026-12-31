-- Migration 015: Account settings (report expiry, branding), task snoozing, and critical finding alerts
-- Security model:
--   - All new tables enforce RLS with owner-only SELECT for authenticated users.
--   - Browser INSERT/UPDATE/DELETE policies are intentionally omitted; all writes
--     run on the server with service_role after verifying auth.uid() ownership.

-- 1. Account preferences & client report branding on profiles
--    Lock down profiles so browser clients cannot UPDATE/INSERT/DELETE directly;
--    all profile writes happen on the server with service_role after auth.uid() checks.
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can delete own profile" ON public.profiles;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS default_report_expiry_days INTEGER NOT NULL DEFAULT 14;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_default_report_expiry_days_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_default_report_expiry_days_check
  CHECK (default_report_expiry_days >= 1 AND default_report_expiry_days <= 90);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS business_name TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS business_logo_data_url TEXT;

-- 2. Task snoozing on fix_tasks
ALTER TABLE public.fix_tasks
  ADD COLUMN IF NOT EXISTS snoozed_until TIMESTAMPTZ;

ALTER TABLE public.fix_tasks
  ADD COLUMN IF NOT EXISTS snooze_reason TEXT;

ALTER TABLE public.fix_tasks
  DROP CONSTRAINT IF EXISTS fix_tasks_status_check;
ALTER TABLE public.fix_tasks
  ADD CONSTRAINT fix_tasks_status_check
  CHECK (status IN ('open', 'done', 'dismissed', 'snoozed'));

CREATE INDEX IF NOT EXISTS idx_fix_tasks_repo_status_snoozed
  ON public.fix_tasks(repository_id, status, snoozed_until);

-- 3. In-app alerts for new critical security findings (no email)
CREATE TABLE IF NOT EXISTS public.alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  repository_id UUID NOT NULL REFERENCES public.repositories(id) ON DELETE CASCADE,
  finding_id UUID REFERENCES public.security_findings(id) ON DELETE CASCADE,
  severity TEXT NOT NULL DEFAULT 'critical'
    CHECK (severity IN ('critical', 'high')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_user_finding_unique
  ON public.alerts(user_id, finding_id)
  WHERE finding_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_alerts_user_unread
  ON public.alerts(user_id, read_at, created_at DESC);

ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own alerts" ON public.alerts;
CREATE POLICY "Users can view own alerts"
  ON public.alerts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
