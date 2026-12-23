-- Publisher directory built from documented citations, not from the desk label.
--
-- Why: public_source_directory groups by articles.source_name, and for current
-- output that column carries the desk's own label on almost every story, so the
-- public sources page reports one publisher. The outlets a reader can actually
-- check are the ones each story records in articles.sources, so the directory is
-- built from those names. Same return shape as the older function so the page
-- renders either one.
--
-- Scope rules, deliberately identical to the older function: published only,
-- arabic and world lanes, a window capped at 72 hours, and Telegram mirrors
-- excluded with strpos rather than a regex over every row.
--
-- The older function is left in place. This one is additive, and the page falls
-- back to the older one until this migration is applied to the database.

create or replace function public.public_source_citations(p_hours integer default 72, p_limit integer default 300)
returns table (
  source_name text,
  source_url text,
  source_language text,
  source_scope text,
  article_count bigint,
  latest_published_at timestamptz,
  correction_count bigint
)
language sql
stable
security definer
set search_path to 'pg_catalog'
as $function$
  with cited as (
    select a.id,
           a.published_at::timestamptz as published_at,
           a.correction_note::text as correction_note,
           coalesce(nullif(btrim(a.source_language::text), ''), 'unknown') as source_language,
           coalesce(nullif(btrim(a.source_scope::text), ''), 'unknown') as source_scope,
           btrim(c.value->>'name') as citation_name,
           c.value->>'url' as citation_url,
           lower(coalesce(a.url, '') || ' ' || coalesce(a.source_url, '') || ' ' || coalesce(a.source_name, '') || ' ' || coalesce(c.value->>'url', '')) as haystack
    from public.articles a
    cross join lateral jsonb_array_elements(coalesce(a.sources, '[]'::jsonb)) as c(value)
    where a.editorial_status = 'published'
      and a.audience_lane in ('arabic', 'world')
      and a.published_at is not null
      and a.published_at <= now()
      and a.published_at >= now() - (greatest(1, least(coalesce(p_hours, 72), 72)) * interval '1 hour')
  )
  select x.citation_name,
         case
           when max(x.citation_url) ~* '^https?://[^/@[:space:]]+([/?#][^[:space:]]*)?$' then left(max(x.citation_url), 4096)
           else null
         end,
         max(x.source_language),
         max(x.source_scope),
         count(distinct x.id)::bigint,
         max(x.published_at),
         count(distinct x.id) filter (where nullif(btrim(x.correction_note), '') is not null)::bigint
  from cited x
  where nullif(x.citation_name, '') is not null
    and strpos(x.haystack, 't.me') = 0
    and strpos(x.haystack, 'telegram') = 0
    and x.citation_name !~* '^(wrldline( news)?|عاجل|news alert|breaking news|editorial desk|غرفة الأخبار العاجلة)$'
  group by x.citation_name
  order by count(distinct x.id) desc, max(x.published_at) desc, x.citation_name asc
  limit greatest(1, least(coalesce(p_limit, 300), 300));
$function$;

comment on function public.public_source_citations(integer, integer) is
  'Publisher directory for the last N hours, built from the documented citations each published story records.';

revoke all on function public.public_source_citations(integer, integer) from public;
grant execute on function public.public_source_citations(integer, integer) to anon, authenticated, service_role;
