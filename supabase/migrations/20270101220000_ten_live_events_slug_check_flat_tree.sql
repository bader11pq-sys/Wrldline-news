-- ten_live_events.slug CHECK: one stored tree on both sides of the restore drill.
--
-- The restore drill compared public.ten_live_events field by field and found a
-- single difference: the source stored this CHECK as a left-nested AND tree
-- (((A) AND (B)) AND (C)) while the dump/restore path stores a flat one
-- (A AND B AND C). PostgreSQL parses those into different trees, so
-- pg_get_constraintdef prints them differently even on the same server version,
-- and the drill's structure comparison could never pass.
--
-- The logic is unchanged: same three conditions, same name, same column, still
-- validated. Recreating the constraint stores the flat form on the source, so the
-- backup and its restore agree and the comparison stays strict - normalising
-- parentheses in the comparison was rejected because it would also hide genuinely
-- different groupings.
--
-- Applied to production on 2027-01-01 in a single transaction, before the drill
-- re-run that verified it. Recorded in supabase_migrations.schema_migrations.

begin;
alter table public.ten_live_events drop constraint ten_live_events_slug_check;
alter table public.ten_live_events add constraint ten_live_events_slug_check
  check ((char_length(slug) >= 3) and (char_length(slug) <= 120) and (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text));
commit;
