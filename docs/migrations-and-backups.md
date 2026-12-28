# Migrations and backups

Two rules and one routine. They exist because the database and the repository
drifted apart: on 2026-12-28 the register held 108 rows while the repository held
119 migration files, and 105 of those files had no row at all. That is fixed, and
this is how it stays fixed.

## 1. Every migration is recorded when it is applied

The register is `supabase_migrations.schema_migrations` in the project database.
Applying a migration by hand in the SQL editor is fine, but the same session must
record it:

```sql
insert into supabase_migrations.schema_migrations (version, name)
values ('20261228090000', 'what_it_does')
on conflict (version) do nothing;
```

`version` is the file's timestamp prefix, `name` is the rest of the filename.
Recording it is what stops the next person, or the next agent, from believing the
site is behind its own schema and from re-applying a migration that already ran.

## 2. The drift check

`scripts/check-migration-register.py` compares every `supabase/migrations/*.sql`
file with the register and fails, listing the files, when one has no row. It runs
as a step in the real-backup job of `.github/workflows/backup-restore.yml`, which
is the only job that holds the connection string. When it fails, record the files
it names, do not delete or rename anything.

## 3. The backup routine

The repository's real backup is a read-only, encrypted logical export that is
restored into a throwaway Postgres before it counts as a backup, and the
encrypted artifact is kept for 30 days. It runs only by dispatch, behind the
`production-backup` environment, so it needs a person:

**Every Monday, dispatch `WRLDLINE Backup Restore Drill` on `main` with
`real_backup` enabled.** That is the whole routine. The run exports, restores,
uploads the encrypted artifact and checks the migration register.

What this does not give you: point-in-time recovery, and a copy outside GitHub.
The project is on the free plan, which has neither. If a backup has to survive
losing the repository's artifacts, download the encrypted file and keep it
somewhere else, or move the project to a plan with vendor backups and PITR.
That is a spending decision, not a technical one.
