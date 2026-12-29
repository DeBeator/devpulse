-- Phase 9 (security hardening):
-- 1. Drop browser INSERT/UPDATE/DELETE policies on public.github_accounts so
--    only server-side service_role (from verified Supabase Auth identities) can write it.
-- 2. Prevent browser/client roles from modifying profiles.email (which receives digests)
--    or forging profiles via direct INSERT.

-- =====================
-- LOCK DOWN github_accounts WRITES
-- =====================
drop policy if exists "Users can insert own github account" on public.github_accounts;
drop policy if exists "Users can update own github account" on public.github_accounts;
drop policy if exists "Users can delete own github account" on public.github_accounts;

-- =====================
-- PROTECT profiles.email FROM BROWSER EDITS
-- =====================
drop policy if exists "Users can insert own profile" on public.profiles;

create or replace function public.prevent_profile_email_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.email is distinct from old.email
     and current_user in ('authenticated', 'anon') then
    raise exception 'Cannot modify profiles.email from client role'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_profile_email_change on public.profiles;
create trigger prevent_profile_email_change
  before update on public.profiles
  for each row execute function public.prevent_profile_email_change();
