-- Editor role helper: restore EXECUTE for authenticated after the 2026-12-16 revoke.
--
-- private.trust_is_editor() is called from row-level-security policies on
--   * public.article_updates      (editor read / insert / delete)
--   * public.article_review_notes (editor read / insert)
-- Postgres evaluates a policy expression with the privileges of the calling role, so an
-- editor's session needs EXECUTE on the helper or every statement against those tables
-- fails with 42501 "permission denied for function trust_is_editor" instead of returning
-- rows. That is what the desk sees today: the dated-updates widget refuses to save and
-- the internal-notes queue cannot load.
--
-- 20261126030000_editor_role_helper_execute.sql granted EXECUTE to authenticated for
-- exactly this reason. 20261216231500_ai_editor_in_chief_authority.sql later re-created
-- the function (widening it to ai_editor_in_chief and direct administrative SQL) and
-- ended with "revoke all ... from public, anon, authenticated", which silently took the
-- grant away again. A fresh replay of the migration history therefore ends revoked, and
-- production matches that replay.
--
-- The helper reads only the caller's own JWT app_metadata role claim (plus current_user,
-- which an API client cannot set) and touches no table, so it reveals nothing the caller
-- does not already know. anon and public stay revoked.
--
-- No table, policy or grant of data access changes here; this only lets the existing
-- policies be evaluated.
-- Rollback: supabase/rollbacks/20261230120000_editor_role_helper_regrant.down.sql
begin;

revoke all on function private.trust_is_editor() from public, anon;
grant execute on function private.trust_is_editor() to authenticated, service_role;

commit;
