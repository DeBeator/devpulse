-- Phase 5: Weekly fix list tasks, shareable client reports, weekly email digest preferences, and AI rate-limit logs.

-- =====================
-- WEEKLY FIX TASKS
-- =====================
create table if not exists public.fix_tasks (
  id uuid primary key default uuid_generate_v4(),
  repository_id uuid references public.repositories(id) on delete cascade not null,
  task_key text not null,
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  category text not null,
  title text not null,
  reason text not null,
  score_impact text not null,
  target_url text,
  target_label text,
  status text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(repository_id, task_key)
);

alter table public.fix_tasks enable row level security;

drop policy if exists "Users can view fix tasks for own repositories" on public.fix_tasks;
create policy "Users can view fix tasks for own repositories"
  on public.fix_tasks for select
  using (
    exists (
      select 1 from public.repositories r
      where r.id = fix_tasks.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can insert fix tasks for own repositories" on public.fix_tasks;
create policy "Users can insert fix tasks for own repositories"
  on public.fix_tasks for insert
  with check (
    exists (
      select 1 from public.repositories r
      where r.id = fix_tasks.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update fix tasks for own repositories" on public.fix_tasks;
create policy "Users can update fix tasks for own repositories"
  on public.fix_tasks for update
  using (
    exists (
      select 1 from public.repositories r
      where r.id = fix_tasks.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete fix tasks for own repositories" on public.fix_tasks;
create policy "Users can delete fix tasks for own repositories"
  on public.fix_tasks for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = fix_tasks.repository_id
      and r.user_id = auth.uid()
    )
  );

create index if not exists idx_fix_tasks_repository_id on public.fix_tasks(repository_id);
create index if not exists idx_fix_tasks_status on public.fix_tasks(status);

drop trigger if exists handle_updated_at on public.fix_tasks;
create trigger handle_updated_at before update on public.fix_tasks
  for each row execute function public.handle_updated_at();

-- =====================
-- SHAREABLE CLIENT REPORTS
-- =====================
create table if not exists public.client_reports (
  id uuid primary key default uuid_generate_v4(),
  repository_id uuid references public.repositories(id) on delete cascade not null,
  created_by uuid references public.profiles(id) on delete cascade not null,
  token text not null unique,
  title text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.client_reports enable row level security;

drop policy if exists "Users can view own client reports" on public.client_reports;
create policy "Users can view own client reports"
  on public.client_reports for select
  using (
    exists (
      select 1 from public.repositories r
      where r.id = client_reports.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can insert own client reports" on public.client_reports;
create policy "Users can insert own client reports"
  on public.client_reports for insert
  with check (
    auth.uid() = created_by
    and exists (
      select 1 from public.repositories r
      where r.id = client_reports.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update own client reports" on public.client_reports;
create policy "Users can update own client reports"
  on public.client_reports for update
  using (
    exists (
      select 1 from public.repositories r
      where r.id = client_reports.repository_id
      and r.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete own client reports" on public.client_reports;
create policy "Users can delete own client reports"
  on public.client_reports for delete
  using (
    exists (
      select 1 from public.repositories r
      where r.id = client_reports.repository_id
      and r.user_id = auth.uid()
    )
  );

create index if not exists idx_client_reports_repository_id on public.client_reports(repository_id);
create index if not exists idx_client_reports_token on public.client_reports(token);

-- =====================
-- WEEKLY DIGEST PREFERENCES ON PROFILES
-- =====================
alter table public.profiles
  add column if not exists weekly_digest_enabled boolean not null default false,
  add column if not exists digest_unsubscribe_token text unique;

-- =====================
-- AI USAGE LOG (PER-USER RATE LIMITING)
-- =====================
create table if not exists public.ai_usage_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  repository_id uuid references public.repositories(id) on delete cascade not null,
  created_at timestamptz not null default now()
);

alter table public.ai_usage_logs enable row level security;

drop policy if exists "Users can view own ai usage" on public.ai_usage_logs;
create policy "Users can view own ai usage"
  on public.ai_usage_logs for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own ai usage" on public.ai_usage_logs;
create policy "Users can insert own ai usage"
  on public.ai_usage_logs for insert
  with check (auth.uid() = user_id);

create index if not exists idx_ai_usage_logs_user_created
  on public.ai_usage_logs(user_id, created_at desc);
