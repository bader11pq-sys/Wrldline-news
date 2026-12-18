# SQL proposal only — documented sources exposure (not applied)

Status: **proposal only; no migration was created, applied or deployed.**
Owner approval is required before applying anything in this file.

## Why it is needed

The coalition story `b4b5eaea-a61f-46d7-8112-ed38d93d7394` records
`source_url = https://www.arabnews.com/...3016877`,
`verification = multi`, `verification_source_count = 2`, but its public trust
record returns `evidence: []` and `claims: []`. The live schema check returned
`column articles.sources does not exist` (PostgREST `42703`), and
`article_evidence` is not readable by `anon`. The second documented source
(Anadolu Agency) therefore exists only in the editorial publish input, not in
any public surface.

The code shipped in the addendum patch already:

- derives every displayed primary/evidence label from the URL it links to,
  resolving known publisher domains (`arabnews.com` → Arab News,
  `aa.com.tr` → Anadolu Agency, etc.) and deduplicating repeated entries;
- reads an optional `sources` array from article rows in the Worker, homepage
  reader, trust panel and daily briefing, validating URLs and rendering each
  name next to its own link.

Once the list is exposed publicly, the existing code will render Arab News and
Anadolu Agency without another code change.

## Proposal

1. Store the documented list on the article (or join it from the editorial
   record) as `sources jsonb not null default '[]'::jsonb`, each item
   `{ "name": text, "url": text }` (optionally `"official": boolean`).
2. Backfill the coalition story from the editor's publish record:
   Arab News (its existing `source_url`) and Anadolu Agency (the second
   documented URL), and record the missing `article_evidence` rows.
3. Expose a sanitized, bounded array from the public RPCs
   `public_news_article(uuid)`, `public_home_news_recent_v3(...)` and
   `get_public_article_trust(uuid, text)`:

```sql
-- PROPOSAL ONLY — do not apply without owner approval.
-- Shape of the sanitized field added to each public projection:
jsonb_build_object(
  'name', left(coalesce(s->>'name', s->>'publisher', ''), 300),
  'url',  s->>'url'
)
-- filtered to http(s) URLs without credentials, limited to 8 distinct entries.
```

4. Keep the existing public projection grants unchanged; never expose raw
   editorial notes, reviewer IDs or unpublished rows.

No SQL in this document has been run against production or staging.
