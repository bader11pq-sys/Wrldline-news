-- Reader verification note + why/next fields (2026-12-19): the editor
-- panel saved verification_note and ten_why/ten_what_next, but no public
-- projection returned them, so the reader page could not show them and
-- «لماذا يهم؟» was rendered from ai_reader_impact instead.
begin;
drop function if exists public.public_news_article(uuid);
create function public.public_news_article(p_id uuid)
 returns table(id uuid, title text, summary text, image_url text, author jsonb, lang text, category text, country text, event_country text, source_language text, source_name text, source_url text, url text, published_at timestamp with time zone, is_breaking boolean, verification text, correction_note text, corrected_at timestamp with time zone, audience_lane text, content_type text, received_at timestamp with time zone, gate_reason text, sources jsonb, image_credit text, verification_note text, ten_why_it_matters_ar text, ten_why_it_matters_en text, ten_what_next_ar text, ten_what_next_en text)
 language sql stable security definer set search_path to 'pg_catalog'
as $function$
  select a.id, left(a.title::text, 1000), left(a.summary::text, 12000),
    left(a.image_url::text, 4096), to_jsonb(a.author), a.lang::text, a.category::text,
    a.country::text, a.event_country::text, a.source_language::text,
    left(a.source_name::text, 300), left(a.source_url::text, 4096), left(a.url::text, 4096),
    a.published_at::timestamptz, a.is_breaking, a.verification::text,
    left(a.correction_note::text, 4000), a.corrected_at::timestamptz,
    a.audience_lane::text, a.content_type::text, a.received_at::timestamptz, a.gate_reason::text,
    coalesce(a.sources,'[]'::jsonb), left(a.image_credit::text,600),
    left(a.verification_note::text,4000), left(a.ten_why_it_matters_ar::text,1200),
    left(a.ten_why_it_matters_en::text,1200), left(a.ten_what_next_ar::text,1200),
    left(a.ten_what_next_en::text,1200)
  from public.articles a
  where a.id = p_id and a.editorial_status = 'published'
    and a.published_at is not null and a.published_at <= now()
  limit 1;
$function$;
revoke all on function public.public_news_article(uuid) from public;
grant execute on function public.public_news_article(uuid) to anon, authenticated, service_role;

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
    'verification_note',left(a.verification_note,4000),'correction_note',left(a.correction_note,1200),'corrected_at',a.corrected_at,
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
-- Stories verified through the trust editor recorded evidence rows but left
-- articles.sources empty, so documented-source lists showed one link.
update public.articles a
set sources = coalesce((
  select jsonb_agg(jsonb_build_object('name', e.publisher, 'url', e.evidence_url,
    'official', e.evidence_type = 'official_statement') order by e.created_at, e.id)
  from public.article_evidence e
  where e.article_id = a.id and private.trust_safe_url(e.evidence_url)
), '[]'::jsonb)
where coalesce(jsonb_array_length(a.sources), 0) = 0
  and exists (select 1 from public.article_evidence e where e.article_id = a.id);

commit;
