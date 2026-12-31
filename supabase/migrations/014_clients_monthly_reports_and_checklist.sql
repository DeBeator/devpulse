-- Migration 014: Clients, monthly client report snapshots, and first-run checklist
-- Security model:
--   - All new tables enforce RLS with owner-only SELECT for authenticated users.
--   - Browser INSERT/UPDATE/DELETE policies are intentionally omitted; all writes
--     run on the server with service_role after verifying auth.uid() ownership.
--   - Deleting a client sets repositories.client_id to NULL so repos are kept.

-- 1. First-run checklist dismissal on profiles (written server-side only)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS checklist_dismissed_at TIMESTAMPTZ;

-- 1b. Track when security findings are resolved by a completed scan
ALTER TABLE public.security_findings
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_security_findings_repo_status_resolved
  ON public.security_findings(repository_id, status, resolved_at);

-- 2. Clients table
CREATE TABLE IF NOT EXISTS public.clients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clients_user_id
  ON public.clients(user_id, created_at DESC);

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own clients" ON public.clients;
CREATE POLICY "Users can view own clients"
  ON public.clients FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 3. Assign repositories to a client (deleting a client keeps its repositories)
ALTER TABLE public.repositories
  ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_repositories_user_client
  ON public.repositories(user_id, client_id);

-- 4. Monthly client reports (draft -> note -> preview -> approve snapshot -> share)
CREATE TABLE IF NOT EXISTS public.monthly_client_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'revoked')),
  maintainer_note TEXT NOT NULL DEFAULT '',
  snapshot_json JSONB,
  token TEXT UNIQUE,
  approved_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_monthly_client_reports_owner
  ON public.monthly_client_reports(user_id, client_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_monthly_client_reports_token
  ON public.monthly_client_reports(token)
  WHERE token IS NOT NULL;

ALTER TABLE public.monthly_client_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own monthly client reports" ON public.monthly_client_reports;
CREATE POLICY "Users can view own monthly client reports"
  ON public.monthly_client_reports FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
