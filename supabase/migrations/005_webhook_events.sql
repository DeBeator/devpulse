-- Ensure webhook_events table exists (fixed so migrations succeed on an empty database)
create table if not exists public.webhook_events (
  id uuid primary key default uuid_generate_v4(),
  repository_id uuid references public.repositories(id) on delete cascade not null,
  event_type text,
  action text,
  github_delivery_id text unique,
  processed boolean default false,
  processed_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

-- Add RLS policies for webhook_events
alter table public.webhook_events enable row level security;

-- webhook_events are inserted by the server (service role)
-- Users can view their own webhook events
drop policy if exists "Users can view webhook events for own repositories" on public.webhook_events;
create policy "Users can view webhook events for own repositories"
  on public.webhook_events for select
  using (
    exists (
      select 1 from public.repositories r
      where r.id = webhook_events.repository_id
      and r.user_id = auth.uid()
    )
  );

-- Add missing columns to webhook_events (safe for pre-existing tables)
alter table public.webhook_events
  add column if not exists event_type text,
  add column if not exists action text,
  add column if not exists github_delivery_id text unique,
  add column if not exists processed boolean default false,
  add column if not exists processed_at timestamptz,
  add column if not exists error text;

create index if not exists idx_webhook_events_repository_id
  on public.webhook_events(repository_id);

create index if not exists idx_webhook_events_github_delivery_id
  on public.webhook_events(github_delivery_id);

create index if not exists idx_webhook_events_processed
  on public.webhook_events(processed);
