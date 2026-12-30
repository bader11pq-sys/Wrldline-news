-- Register read and write-back for hand-applied migrations.
--
-- Production schema changes are applied by hand in the SQL dashboard, because the
-- staging-migrations workflow is deliberately staging-only. Nothing wrote the version
-- back, so the register drifted from the repository: 20261126030000 was applied and then
-- silently overwritten by a later migration that revoked its grant, and the desk lost the
-- dated-updates widget as a result.
--
-- These two functions are the smallest thing that closes that gap:
--   * public.migrations_register()      reads the register, for the weekly drift check.
--   * public.record_applied_migration() records one version, for the write-back step.
-- Both are service_role only. anon and authenticated can neither read nor write the register.

create or replace function public.migrations_register()
returns table (version text, name text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $fn$
  select m.version, m.name from supabase_migrations.schema_migrations m order by m.version;
$fn$;

revoke all on function public.migrations_register() from public, anon, authenticated;
grant execute on function public.migrations_register() to service_role;

create or replace function public.record_applied_migration(
  p_version text,
  p_name text,
  p_statements text[] default null,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
begin
  if p_version is null or p_version !~ '^[0-9]{8,14}$' then
    raise exception 'version must be 8 to 14 digits' using errcode = '22023';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'name is required' using errcode = '22023';
  end if;
  insert into supabase_migrations.schema_migrations (version, name, statements, created_by)
  values (p_version, p_name, p_statements, coalesce(p_note, 'recorded by scripts/record-migration.mjs'))
  on conflict (version) do update
    set name = excluded.name,
        statements = coalesce(excluded.statements, supabase_migrations.schema_migrations.statements),
        created_by = excluded.created_by;
  return p_version;
end;
$fn$;

revoke all on function public.record_applied_migration(text, text, text[], text) from public, anon, authenticated;
grant execute on function public.record_applied_migration(text, text, text[], text) to service_role;

notify pgrst, 'reload schema';
