-- Phase 3: GitHub App integration.
-- Stops storing long-lived user OAuth access tokens and adds installation tracking.

-- Remove stored user access tokens from github_accounts
alter table public.github_accounts
  drop column if exists access_token;

-- Track GitHub App installations linked to DevPulse users
create table if not exists public.github_installations (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  installation_id bigint not null,
  account_login text not null,
  account_type text not null default 'User',
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, installation_id)
);

alter table public.github_installations enable row level security;

drop policy if exists "Users can view own github installations" on public.github_installations;
create policy "Users can view own github installations"
  on public.github_installations for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own github installations" on public.github_installations;
create policy "Users can insert own github installations"
  on public.github_installations for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own github installations" on public.github_installations;
create policy "Users can update own github installations"
  on public.github_installations for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete own github installations" on public.github_installations;
create policy "Users can delete own github installations"
  on public.github_installations for delete
  using (auth.uid() = user_id);

create index if not exists idx_github_installations_user_id
  on public.github_installations(user_id);

create index if not exists idx_github_installations_installation_id
  on public.github_installations(installation_id);

drop trigger if exists handle_updated_at on public.github_installations;
create trigger handle_updated_at before update on public.github_installations
  for each row execute function public.handle_updated_at();

-- Link repositories to a GitHub App installation (NULL means legacy OAuth repo needing reinstall)
alter table public.repositories
  add column if not exists installation_id bigint;

create index if not exists idx_repositories_installation_id
  on public.repositories(installation_id);
