-- Reverts 20261230120000_editor_role_helper_regrant.sql.
-- Warning: after this runs, the editor policies on article_updates and
-- article_review_notes raise 42501 for authenticated callers again, which takes the
-- dated-updates widget and the internal-notes queue offline.
begin;

revoke execute on function private.trust_is_editor() from authenticated, service_role;

commit;
