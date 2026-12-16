-- Badr (site owner) granted Amal, the AI editor-in-chief of WRLDLINE NEWS,
-- full publishing authority on 2026-12-16: she writes and publishes news and
-- articles in Arabic and English without per-item human approval.
-- This widens private.trust_is_editor() only for:
--   1. authenticated users whose app_metadata role is editor/admin (unchanged),
--   2. authenticated users whose app_metadata role is ai_editor_in_chief,
--   3. direct administrative SQL execution (postgres / service_role /
--      supabase_admin), which is already unreachable by anon/authenticated
--      API clients and is how the editorial desk publishes.
-- Public/anon access is unchanged; RLS policies are unchanged.

create or replace function private.trust_is_editor()
returns boolean
language sql
stable
set search_path = pg_catalog
as $$
  select current_user in ('postgres', 'service_role', 'supabase_admin')
      or (auth.uid() is not null
          and coalesce(auth.jwt()->'app_metadata'->>'role', '')
              in ('editor', 'admin', 'ai_editor_in_chief'));
$$;

revoke all on function private.trust_is_editor() from public, anon, authenticated;
