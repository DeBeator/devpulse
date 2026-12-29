-- Phase 8: Track periodic GitHub user access verification and revocation per connected repository.

alter table public.repositories
  add column if not exists access_verified_at timestamptz,
  add column if not exists access_revoked boolean not null default false;

create index if not exists idx_repositories_access_revoked
  on public.repositories(access_revoked);
