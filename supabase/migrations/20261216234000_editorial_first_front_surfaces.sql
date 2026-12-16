-- Editorial-first front surfaces (2026-12-16, Badr's decision).
-- Homepage, sections, shorts, breaking, exclusive and most-read show only
-- originally edited WRLDLINE stories. The RSS/NewsData archive stays in the
-- database and remains reachable through archive/search RPCs, untouched.
-- A story is editorial-original when its author is the WRLDLINE newsroom or
-- its source_name is WRLDLINE NEWS (the referenced source stays in source_url).

CREATE OR REPLACE FUNCTION public.public_breaking_feed(p_limit integer DEFAULT 8, p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(id uuid, title text, summary text, image_url text, lang text, source_language text, category text, source_name text, source_url text, url text, published_at timestamp with time zone, is_breaking boolean, content_type text, verification text, correction_note text, corrected_at timestamp with time zone, audience_lane text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
  select a.id, left(a.title::text, 1000), left(a.summary::text, 1200),
    left(a.image_url::text, 4096), a.lang::text, a.source_language::text,
    a.category::text, left(a.source_name::text, 300), left(a.source_url::text, 4096),
    left(a.url::text, 4096), a.published_at::timestamptz, a.is_breaking,
    a.content_type::text, a.verification::text, left(a.correction_note::text, 4000),
    a.corrected_at::timestamptz, a.audience_lane::text
  from public.articles a
  where a.editorial_status = 'published' and (a.author='غرفة تحرير وردلاين نيوز' or upper(btrim(coalesce(a.source_name,'')))='WRLDLINE NEWS') and a.is_breaking
    and a.audience_lane in ('arabic', 'world') and a.newsdata_only is not true
    and a.published_at <= now() and (p_since is null or a.published_at >= p_since)
  order by a.published_at desc, a.id asc
  limit greatest(1, least(coalesce(p_limit, 8), 30));
$function$;

CREATE OR REPLACE FUNCTION public.public_exclusive_feed(p_limit integer DEFAULT 5)
 RETURNS TABLE(id uuid, title text, summary text, image_url text, lang text, source_language text, category text, source_name text, source_url text, url text, published_at timestamp with time zone, is_breaking boolean, content_type text, verification text, correction_note text, corrected_at timestamp with time zone, audience_lane text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$ select a.id, left(a.title::text,1000), left(a.summary::text,1200), left(a.image_url::text,4096), a.lang::text, a.source_language::text, a.category::text, left(a.source_name::text,300), left(a.source_url::text,4096), left(a.url::text,4096), a.published_at::timestamptz, a.is_breaking, a.content_type::text, a.verification::text, left(a.correction_note::text,4000), a.corrected_at::timestamptz, a.audience_lane::text from public.articles a where a.editorial_status='published' and (a.author='غرفة تحرير وردلاين نيوز' or upper(btrim(coalesce(a.source_name,'')))='WRLDLINE NEWS') and a.published_at is not null and a.published_at <= now() and a.is_exclusive = true and a.audience_lane in ('arabic','world') order by a.published_at desc, a.id asc limit greatest(1, least(coalesce(p_limit,5),30)); $function$;

CREATE OR REPLACE FUNCTION public.public_home_news_recent_v3(p_limit integer DEFAULT 100, p_before timestamp with time zone DEFAULT now(), p_since timestamp with time zone DEFAULT NULL::timestamp with time zone, p_offset integer DEFAULT 0, p_newsdata_only boolean DEFAULT NULL::boolean, p_is_breaking boolean DEFAULT NULL::boolean, p_is_exclusive boolean DEFAULT NULL::boolean)
 RETURNS TABLE(id uuid, title text, summary text, image_url text, lang text, category text, country text, event_country text, source_language text, source_scope text, language_detection text, source_name text, source_url text, url text, published_at timestamp with time zone, is_breaking boolean, verification text, correction_note text, corrected_at timestamp with time zone, media_type text, content_type text, sponsor_name text, sponsor_url text, ai_country_code text, ai_summary text, ai_reader_impact text, ai_watch_next text, ai_risk_level text, ai_risk_score integer, is_exclusive boolean, exclusive_type text, newsdata_article_id text, newsdata_categories text[], newsdata_ai_tags jsonb, newsdata_sentiment text, newsdata_ai_summary text, newsdata_fetched_at timestamp with time zone, newsdata_only boolean, article_translations jsonb, verification_source_count integer, verification_independent_count integer, verification_official_count integer, verification_conflict_count integer, verification_correction_count integer, verification_retraction_count integer, verification_updated_at timestamp with time zone, verification_note text, editorial_trust_status text, trust_needs_review boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select a.id,left(a.title::text,1000),left(a.summary::text,12000),left(a.image_url::text,4096),
  a.lang::text,a.category::text,a.country::text,a.event_country::text,a.source_language::text,
  a.source_scope::text,a.language_detection::text,left(a.source_name::text,300),
  left(a.source_url::text,4096),left(a.url::text,4096),a.published_at::timestamptz,a.is_breaking,
  a.verification::text,left(a.correction_note::text,4000),a.corrected_at::timestamptz,
  a.media_type::text,a.content_type::text,left(a.sponsor_name::text,300),left(a.sponsor_url::text,4096),
  a.ai_country_code::text,left(a.ai_summary::text,12000),left(a.ai_reader_impact::text,900),
  left(a.ai_watch_next::text,900),a.ai_risk_level::text,a.ai_risk_score,a.is_exclusive,a.exclusive_type,
  a.newsdata_article_id::text,a.newsdata_categories,a.newsdata_ai_tags,a.newsdata_sentiment::text,
  left(a.newsdata_ai_summary::text,12000),a.newsdata_fetched_at::timestamptz,a.newsdata_only,
  coalesce((select jsonb_agg(jsonb_build_object(
    'lang',t.lang,'title',left(t.title::text,1000),'summary',left(t.summary::text,12000),
    'ai_summary',left(t.ai_summary::text,12000),'translation_status',t.translation_status,
    'translation_source',t.translation_source
  ) order by t.lang) from public.article_translations t
    where t.article_id=a.id and t.translation_status='published' and nullif(btrim(t.title),'') is not null),'[]'::jsonb),
  a.verification_source_count,a.verification_independent_count,a.verification_official_count,
  a.verification_conflict_count,a.verification_correction_count,a.verification_retraction_count,
  a.verification_updated_at,left(a.verification_note::text,4000),
  case when a.trust_needs_review then case when a.editorial_trust_status='disputed' then 'disputed' else 'unconfirmed' end else a.editorial_trust_status end,
  a.trust_needs_review
 from public.articles a
 where a.editorial_status='published' and (a.author='غرفة تحرير وردلاين نيوز' or upper(btrim(coalesce(a.source_name,'')))='WRLDLINE NEWS') and a.published_at is not null
  and a.audience_lane = 'arabic'
  and a.published_at<=least(coalesce(p_before,now()),now())
  and (p_since is null or a.published_at>=p_since)
  and (p_newsdata_only is null or a.newsdata_only=p_newsdata_only)
  and (p_is_breaking is null or a.is_breaking=p_is_breaking)
  and (p_is_exclusive is null or a.is_exclusive=p_is_exclusive)
 order by a.published_at desc,a.id asc
 limit greatest(1,least(coalesce(p_limit,100),1000))
 offset greatest(0,least(coalesce(p_offset,0),50000000));
$function$;

CREATE OR REPLACE FUNCTION public.public_section_feed(p_category text, p_limit integer DEFAULT 30, p_before timestamp with time zone DEFAULT now(), p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, title text, summary text, image_url text, lang text, category text, country text, source_name text, source_url text, url text, published_at timestamp with time zone, is_breaking boolean, content_type text, ai_summary text, audience_lane text, author jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$ select a.id,left(a.title::text,1000),left(a.summary::text,700),left(a.image_url::text,4096),a.lang::text,a.category::text,a.country::text,left(a.source_name::text,300),left(a.source_url::text,4096),left(a.url::text,4096),a.published_at::timestamptz,a.is_breaking,a.content_type::text,left(a.ai_summary::text,400),a.audience_lane::text,to_jsonb(a.author) from public.articles a where a.editorial_status='published' and (a.author='غرفة تحرير وردلاين نيوز' or upper(btrim(coalesce(a.source_name,'')))='WRLDLINE NEWS') and a.published_at is not null and a.published_at<=least(coalesce(p_before,now()),now()) and (a.audience_lane in ('arabic','world') or (lower(btrim(coalesce(p_category,'')))='sports' and a.audience_lane='leisure')) and a.category is not null and lower(btrim(a.category::text))=lower(btrim(coalesce(p_category,''))) order by a.published_at desc,a.id asc limit greatest(1,least(coalesce(p_limit,30),60)) offset greatest(0,least(coalesce(p_offset,0),50000)); $function$;

CREATE OR REPLACE FUNCTION public.public_top_read_articles(p_days integer DEFAULT 7, p_limit integer DEFAULT 5)
 RETURNS TABLE(id uuid, title text, summary text, image_url text, lang text, category text, country text, event_country text, source_language text, source_scope text, language_detection text, source_name text, source_url text, url text, published_at timestamp with time zone, is_breaking boolean, content_type text, ai_summary text, ai_reader_impact text, ai_watch_next text, ai_risk_level text, ai_risk_score integer, view_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
  select
    a.id, left(a.title::text, 1000), left(a.summary::text, 12000), left(a.image_url::text, 4096),
    a.lang::text, a.category::text, a.country::text, a.event_country::text, a.source_language::text,
    a.source_scope::text, a.language_detection::text, left(a.source_name::text, 300),
    left(a.source_url::text, 4096), left(a.url::text, 4096), a.published_at, a.is_breaking,
    a.content_type::text, left(a.ai_summary::text, 1200), left(a.ai_reader_impact::text, 900),
    left(a.ai_watch_next::text, 900), a.ai_risk_level::text, a.ai_risk_score, count(*)::bigint
  from public.audience_events e
  join public.articles a on a.id = e.article_id
  where e.event_name = 'view_article'
    and e.article_id is not null and e.session_id is not null
    and e.occurred_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 30)))
    and a.editorial_status = 'published' and (a.author='غرفة تحرير وردلاين نيوز' or upper(btrim(coalesce(a.source_name,'')))='WRLDLINE NEWS')
    and a.audience_lane in ('arabic','world')
    and a.published_at is not null and a.published_at <= now()
  group by a.id
  having count(distinct e.session_id) >= 3
  order by count(*) desc, max(e.occurred_at) desc, a.id asc
  limit greatest(1, least(coalesce(p_limit, 5), 10));
$function$;
