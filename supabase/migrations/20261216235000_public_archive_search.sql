-- WRLDLINE · full-archive search (2026-12-16)
--
-- Why this migration exists:
--   * The homepage search overlay only searched the ~50 stories already
--     loaded on the page, so almost the whole archive was unreachable by
--     search even though it stays in the database.
--   * public_news_list / public_news_recent are chronological feeds, not
--     search: no text matching, no relevance ranking.
--
-- What this adds (additive only; no existing function or editorial field
-- is changed):
--   * wrldline_search_norm(): one Arabic/English normalisation, so "غزة" /
--     "غزه", "إيران" / "ايران", diacritics, tatweel and Arabic-Indic digits
--     all match each other.
--   * Stored normalised search text on articles and article_translations,
--     maintained by trigger and backfilled once. Stored text (rather than
--     an expression index) matters: measured on production, recomputing
--     the normalisation during index recheck made a common-term search
--     ("the", 36k matches) take ~30 s, far over the 3 s anon timeout;
--     substring matching on the stored text is orders of magnitude faster.
--   * Trigram GIN indexes over the stored search text, so an Arabic query
--     can also find a story through its published Arabic translation
--     (and vice versa).
--   * public_archive_search(): every published story in the archive
--     (all audience lanes; the front-page lane gate is a display rule, not
--     a search rule), except sources the publication gate explicitly
--     blocked (gate_reason = 'blocked_source'). Review/rejected rows and
--     future-dated rows stay unreachable. Results are ranked by relevance
--     (phrase/title matches first, public-lane and editorial-original
--     boosts) with a recency component, then newest first. Scoring is
--     bounded to the newest 5000 matches so ultra-common terms stay fast;
--     total_count still reports every match.
--
-- Live application note: on production the columns were added first, the
-- backfill ran in batches, and the indexes were created with
-- CREATE INDEX CONCURRENTLY to avoid blocking ingest; the plain statements
-- below produce the same end state on a fresh database.

begin;

create extension if not exists pg_trgm with schema extensions;

-- Normalisation shared by the stored text and the query. Diacritics
-- (U+064B..U+065F), superscript alef (U+0670) and tatweel (U+0640) are
-- removed first so a vocalised word stays one token; remaining
-- punctuation becomes a space.
create or replace function public.wrldline_search_norm(p_text text)
returns text
language sql
immutable
parallel safe
set search_path to 'pg_catalog'
as $function$
  select btrim(regexp_replace(
    regexp_replace(
      translate(lower(coalesce(p_text, '')),
        'إأآٱىةؤئیک٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
        'اااايهوييك01234567890123456789'),
      '[' || chr(1611) || '-' || chr(1631) || chr(1648) || chr(1600) || ']',
      '', 'g'),
    '[^[:alnum:]]+', ' ', 'g'));
$function$;

comment on function public.wrldline_search_norm(text) is
  'Arabic/English search normalisation: case, hamza/alef forms, ة/ه, ى/ي, diacritics, tatweel and Arabic-Indic digits folded; punctuation to spaces.';

revoke all on function public.wrldline_search_norm(text) from public;
grant execute on function public.wrldline_search_norm(text) to anon, authenticated, service_role;

alter table public.articles
  add column if not exists wrldline_search_text text,
  add column if not exists wrldline_search_title_norm text;

alter table public.article_translations
  add column if not exists wrldline_search_text text,
  add column if not exists wrldline_search_title_norm text;

create or replace function public.wrldline_articles_search_text()
returns trigger
language plpgsql
set search_path to 'pg_catalog'
as $function$
begin
  new.wrldline_search_title_norm := public.wrldline_search_norm(new.title);
  new.wrldline_search_text := public.wrldline_search_norm(
    coalesce(new.title, '') || ' ' ||
    left(coalesce(new.summary, ''), 4000) || ' ' ||
    coalesce(new.source_name, '') || ' ' ||
    coalesce(new.category, '') || ' ' ||
    coalesce(new.country, '') || ' ' ||
    coalesce(new.event_country, '') || ' ' ||
    coalesce(new.entities::text, ''));
  return new;
end;
$function$;

create or replace function public.wrldline_translations_search_text()
returns trigger
language plpgsql
set search_path to 'pg_catalog'
as $function$
begin
  new.wrldline_search_title_norm := public.wrldline_search_norm(new.title);
  new.wrldline_search_text := public.wrldline_search_norm(
    coalesce(new.title, '') || ' ' || left(coalesce(new.summary, ''), 4000));
  return new;
end;
$function$;

revoke all on function public.wrldline_articles_search_text() from public;
revoke all on function public.wrldline_translations_search_text() from public;

drop trigger if exists articles_wrldline_search_text on public.articles;
create trigger articles_wrldline_search_text
  before insert or update of title, summary, source_name, category, country,
    event_country, entities
  on public.articles
  for each row execute function public.wrldline_articles_search_text();

drop trigger if exists article_translations_wrldline_search_text
  on public.article_translations;
create trigger article_translations_wrldline_search_text
  before insert or update of title, summary
  on public.article_translations
  for each row execute function public.wrldline_translations_search_text();

-- One-time backfill (batched on production; a single pass here).
update public.articles set
  wrldline_search_title_norm = public.wrldline_search_norm(title),
  wrldline_search_text = public.wrldline_search_norm(
    coalesce(title, '') || ' ' ||
    left(coalesce(summary, ''), 4000) || ' ' ||
    coalesce(source_name, '') || ' ' ||
    coalesce(category, '') || ' ' ||
    coalesce(country, '') || ' ' ||
    coalesce(event_country, '') || ' ' ||
    coalesce(entities::text, ''))
where wrldline_search_text is null;

update public.article_translations set
  wrldline_search_title_norm = public.wrldline_search_norm(title),
  wrldline_search_text = public.wrldline_search_norm(
    coalesce(title, '') || ' ' || left(coalesce(summary, ''), 4000))
where wrldline_search_text is null;

create index if not exists articles_archive_search_trgm_idx
  on public.articles
  using gin (wrldline_search_text extensions.gin_trgm_ops)
  where editorial_status = 'published';

create index if not exists article_translations_archive_search_trgm_idx
  on public.article_translations
  using gin (wrldline_search_text extensions.gin_trgm_ops)
  where translation_status = 'published';

create or replace function public.public_archive_search(
  p_query text,
  p_limit integer default 30,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  summary text,
  image_url text,
  lang text,
  category text,
  country text,
  event_country text,
  source_language text,
  source_scope text,
  language_detection text,
  source_name text,
  source_url text,
  url text,
  published_at timestamp with time zone,
  is_breaking boolean,
  is_exclusive boolean,
  content_type text,
  media_type text,
  audience_lane text,
  editorial_status text,
  verification text,
  correction_note text,
  corrected_at timestamp with time zone,
  sponsor_name text,
  sponsor_url text,
  ai_summary text,
  ai_reader_impact text,
  ai_watch_next text,
  ai_risk_level text,
  ai_risk_score integer,
  article_translations jsonb,
  rank_score double precision,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path to 'pg_catalog'
as $function$
declare
  v_norm text := public.wrldline_search_norm(left(coalesce(p_query, ''), 160));
  v_terms text[];
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 50));
  v_offset integer := greatest(0, least(coalesce(p_offset, 0), 10000));
  v_phrase text;
  v_article_match text;
  v_trans_match text;
  v_term_score text;
  v_sql text;
begin
  select array_agg(distinct t) into v_terms
  from unnest(string_to_array(v_norm, ' ')) as t
  where t <> '';

  -- Ultra-common words carry no search signal and match tens of thousands
  -- of stories (measured: "the" = 36k matches, seconds of heap fetches),
  -- so they never drive the archive scan. Mixed queries simply drop them;
  -- a stopword-only query returns nothing and the UI falls back to its
  -- local search over the loaded stories.
  select array_agg(t) into v_terms
  from unnest(coalesce(v_terms, array[]::text[])) as t
  where t not in (
    'the','and','for','with','from','that','this','are','was','were','has',
    'have','had','will','would','can','could','should','its','not','but',
    'all','any','who','what','when','where','which','than','then','into',
    'over','after','before','about','said','says',
    'علي','الي','ان','ما','لا','هو','هي','كان','كانت','بعد','قبل','عند',
    'لدي','بين','غير','اكثر','ايضا','ذو','ذات','لم','لن','لو','اذا','كما',
    'حتي','منذ','خلال','نحو','ضد','دون','قال','قالت','في','من','عن','مع',
    'انها','انه','وهي','وهو','وفي','ومن','ولا','وما','قد','لقد','تم','يتم'
  );

  -- Trigram indexes need at least one term of 3+ characters; shorter
  -- queries return nothing here and the UI falls back to its local search
  -- over the loaded stories instead of seq-scanning the archive.
  if v_terms is null
     or not exists (select 1 from unnest(v_terms) as t where length(t) >= 3) then
    return;
  end if;
  v_phrase := array_to_string(v_terms, ' ');

  -- Terms are normalised to alphanumerics/spaces only; quote_literal keeps
  -- the built statement safe regardless. Literal patterns (rather than
  -- parameters) let the planner pick the trigram indexes.
  select string_agg('a.wrldline_search_text like ' || quote_literal('%' || t || '%'), ' and '),
         string_agg('t.wrldline_search_text like ' || quote_literal('%' || t || '%'), ' and '),
         string_agg(
           '(case when coalesce(a.wrldline_search_title_norm, '''') like ' || quote_literal('%' || t || '%') ||
           ' or coalesce(c.trans_titles, '''') like ' || quote_literal('%' || t || '%') ||
           ' then 4 else 1 end)', ' + ')
    into v_article_match, v_trans_match, v_term_score
  from unnest(v_terms) as t;

  v_sql := $q$
    with candidates as (
      select a.id, a.published_at, null::text as trans_titles
      from public.articles a
      where a.editorial_status = 'published'
        and a.published_at is not null and a.published_at <= now()
        and a.gate_reason is distinct from 'blocked_source'
        and ($q$ || v_article_match || $q$)
      union
      select a.id, a.published_at, t.wrldline_search_title_norm as trans_titles
      from public.article_translations t
      join public.articles a on a.id = t.article_id
      where t.translation_status = 'published'
        and a.editorial_status = 'published'
        and a.published_at is not null and a.published_at <= now()
        and a.gate_reason is distinct from 'blocked_source'
        and ($q$ || v_trans_match || $q$)
    ),
    deduped as (
      select c.id, max(c.published_at) as published_at,
             string_agg(c.trans_titles, ' ') as trans_titles
      from candidates c
      group by c.id
    ),
    totals as (
      select count(*) as total_count from deduped
    ),
    capped as (
      select d.id, d.published_at, d.trans_titles
      from deduped d
      order by d.published_at desc, d.id asc
      limit 5000
    ),
    scored as (
      select a.id,
        ((case when coalesce(a.wrldline_search_title_norm, '') like $q$ || quote_literal('%' || v_phrase || '%') || $q$
              or coalesce(c.trans_titles, '') like $q$ || quote_literal('%' || v_phrase || '%') || $q$
              then 12 else 0 end)
        + ($q$ || v_term_score || $q$)
        + (case when a.audience_lane in ('arabic', 'world') then 2
                when a.audience_lane = 'leisure' then 1 else 0 end)
        + (case when a.author = 'غرفة تحرير وردلاين نيوز'
                  or upper(btrim(coalesce(a.source_name, ''))) = 'WRLDLINE NEWS'
                then 2 else 0 end)
        + least(4, greatest(0,
            4 - extract(epoch from (now() - a.published_at)) / 86400.0 / 7.0))
        )::double precision as rank_score,
        a.published_at
      from capped c
      join public.articles a on a.id = c.id
    ),
    page as (
      select s.id, s.rank_score, s.published_at,
             (select total_count from totals) as total_count
      from scored s
      order by s.rank_score desc, s.published_at desc, s.id asc
      limit $q$ || v_limit || $q$ offset $q$ || v_offset || $q$
    )
    select a.id, left(a.title::text, 1000), left(a.summary::text, 4000),
      left(a.image_url::text, 4096), a.lang::text, a.category::text,
      a.country::text, a.event_country::text, a.source_language::text,
      a.source_scope::text, a.language_detection::text,
      left(a.source_name::text, 300), left(a.source_url::text, 4096),
      left(a.url::text, 4096), a.published_at::timestamptz, a.is_breaking,
      a.is_exclusive, a.content_type::text, a.media_type::text,
      a.audience_lane::text, a.editorial_status::text, a.verification::text,
      left(a.correction_note::text, 4000), a.corrected_at::timestamptz,
      left(a.sponsor_name::text, 300), left(a.sponsor_url::text, 4096),
      left(a.ai_summary::text, 1200), left(a.ai_reader_impact::text, 900),
      left(a.ai_watch_next::text, 900), a.ai_risk_level::text, a.ai_risk_score,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'lang', t.lang, 'title', left(t.title::text, 1000),
          'summary', left(t.summary::text, 4000),
          'ai_summary', left(t.ai_summary::text, 1200),
          'translation_status', t.translation_status,
          'translation_source', t.translation_source
        ) order by t.lang)
        from public.article_translations t
        where t.article_id = a.id and t.translation_status = 'published'
          and nullif(btrim(t.title), '') is not null
      ), '[]'::jsonb),
      p.rank_score, p.total_count
    from page p
    join public.articles a on a.id = p.id
    order by p.rank_score desc, p.published_at desc, p.id asc
  $q$;

  return query execute v_sql;
end;
$function$;

comment on function public.public_archive_search(text, integer, integer) is
  'Full-archive search over every published story (all lanes except blocked sources), Arabic/English normalised, ranked by relevance then recency.';

revoke all on function public.public_archive_search(text, integer, integer) from public;
grant execute on function public.public_archive_search(text, integer, integer) to anon, authenticated, service_role;

commit;
