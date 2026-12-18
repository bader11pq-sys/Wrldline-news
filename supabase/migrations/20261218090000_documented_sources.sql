-- Documented sources persisted publicly (2026-12-18): the desk recorded
-- sources in story files but only the primary URL reached the DB, so the
-- «مصادر متعددة» badge rested on a count the reader could not inspect.
alter table public.articles add column if not exists sources jsonb not null default '[]'::jsonb;
comment on column public.articles.sources is 'Documented sources [{name,url,official}] actually checked by the desk; grade derives from distinct domains here.';
drop function if exists public.public_home_news_recent_v3(integer,timestamp with time zone,timestamp with time zone,integer,boolean,boolean,boolean);
CREATE OR REPLACE FUNCTION public.public_home_news_recent_v3(p_limit integer DEFAULT 100, p_before timestamp with time zone DEFAULT now(), p_since timestamp with time zone DEFAULT NULL::timestamp with time zone, p_offset integer DEFAULT 0, p_newsdata_only boolean DEFAULT NULL::boolean, p_is_breaking boolean DEFAULT NULL::boolean, p_is_exclusive boolean DEFAULT NULL::boolean)
 RETURNS TABLE(id uuid, title text, summary text, image_url text, lang text, category text, country text, event_country text, source_language text, source_scope text, language_detection text, source_name text, source_url text, url text, published_at timestamp with time zone, is_breaking boolean, verification text, correction_note text, corrected_at timestamp with time zone, media_type text, content_type text, sponsor_name text, sponsor_url text, ai_country_code text, ai_summary text, ai_reader_impact text, ai_watch_next text, ai_risk_level text, ai_risk_score integer, is_exclusive boolean, exclusive_type text, newsdata_article_id text, newsdata_categories text[], newsdata_ai_tags jsonb, newsdata_sentiment text, newsdata_ai_summary text, newsdata_fetched_at timestamp with time zone, newsdata_only boolean, article_translations jsonb, verification_source_count integer, verification_independent_count integer, verification_official_count integer, verification_conflict_count integer, verification_correction_count integer, verification_retraction_count integer, verification_updated_at timestamp with time zone, verification_note text, editorial_trust_status text, trust_needs_review boolean, sources jsonb)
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
  a.trust_needs_review, coalesce(a.sources,'[]'::jsonb)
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
$function$
;
CREATE OR REPLACE FUNCTION public.get_public_article_trust(p_article_id uuid, p_lang text DEFAULT 'ar'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare result jsonb; translation jsonb;
begin
  select jsonb_build_object(
    'id',a.id,'canonical_url','/news/'||a.id,'lang',a.lang,'source_language',coalesce(a.source_language,a.lang),
    'source_name',a.source_name,'sources',coalesce(a.sources,'[]'::jsonb),'source_url',case when private.trust_safe_url(a.url) then a.url when private.trust_safe_url(a.source_url) then a.source_url end,
    'editorial_trust_status',case when a.trust_needs_review then case when a.editorial_trust_status='disputed' then 'disputed' else 'unconfirmed' end else a.editorial_trust_status end,
    'trust_needs_review',a.trust_needs_review,'verification',a.verification,'verification_source_count',a.verification_source_count,'verification_independent_count',a.verification_independent_count,'trust_reviewed_at',a.trust_reviewed_at,
    'human_translation_status',a.human_translation_status,'human_translation_reviewed_at',a.human_translation_reviewed_at,
    'agency_name',a.agency_name,'agency_account_url',case when private.trust_safe_url(a.agency_account_url) then a.agency_account_url end,
    'agency_statement_url',case when private.trust_safe_url(a.agency_statement_url) then a.agency_statement_url end,
    'agency_narrative',left(a.agency_narrative,6000),'trust_source_excerpt',left(a.trust_source_excerpt,6000),
    'correction_note',left(a.correction_note,1200),'corrected_at',a.corrected_at,
    'evidence',coalesce((select jsonb_agg(x.obj) from (select jsonb_build_object(
      'publisher',e.publisher,'evidence_url',e.evidence_url,'evidence_type',e.evidence_type,
      'independence_recorded',e.independent_source and e.independence_reviewed_at is not null and e.independence_reviewed_by is not null)
      obj from public.article_evidence e where e.article_id=a.id and private.trust_safe_url(e.evidence_url) order by e.created_at,e.id limit 100) x),'[]'::jsonb),
    'claims',coalesce((select jsonb_agg(x.obj) from (select jsonb_build_object(
      'claim_text',c.claim_text,'status',case when c.status='confirmed' and (a.trust_needs_review or not private.trust_claim_current(c.id)) then 'unconfirmed' else c.status end,'reviewed_at',c.reviewed_at,
      'supporting_evidence',coalesce((select jsonb_agg(s.obj) from (select jsonb_build_object('publisher',e.publisher,'evidence_url',e.evidence_url) obj
        from public.article_evidence e where e.article_id=a.id and e.id=any(c.supporting_evidence_ids) and private.trust_safe_url(e.evidence_url) order by e.created_at limit 100) s),'[]'::jsonb)) obj
      from public.article_claims c where c.article_id=a.id order by c.created_at,c.id limit 100) x),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(x.obj) from (select jsonb_build_object(
      'changed_at',l.changed_at,'change_type',l.change_type,'entity_type',l.entity_type,'public_note',l.public_note) obj
      from public.article_change_log l where l.article_id=a.id and l.public_safe order by l.changed_at desc,l.id limit 100) x),'[]'::jsonb)
  ) into result from public.articles a where a.id=p_article_id and a.editorial_status='published'
    and a.published_at is not null and a.published_at<=now() limit 1;
  if result is null then return null; end if;
  if to_regclass('public.article_translations') is not null then
    execute 'select jsonb_build_object(''lang'',lang,''title'',title,''summary'',summary,''translation_source'',translation_source,''reviewed_at'',reviewed_at)
      from public.article_translations where article_id=$1 and lang=$2 and translation_status=''published'' and reviewed_by is not null and reviewed_at is not null and nullif(btrim(human_review_note),'''') is not null limit 1'
      into translation using p_article_id,p_lang;
  end if;
  return result||jsonb_build_object('reviewed_translation',translation);
end; $function$
;
revoke all on function public.public_home_news_recent_v3(integer,timestamp with time zone,timestamp with time zone,integer,boolean,boolean,boolean) from public;
grant execute on function public.public_home_news_recent_v3(integer,timestamp with time zone,timestamp with time zone,integer,boolean,boolean,boolean) to anon, authenticated, service_role;
alter table public.articles add column if not exists image_credit text;
update public.articles a set image_credit=(select e->>'name' from jsonb_array_elements(coalesce(a.entities,'[]'::jsonb)) e where e->>'type'='image_credit' limit 1)
where a.image_credit is null;
