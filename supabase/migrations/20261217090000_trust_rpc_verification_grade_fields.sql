-- Verification grade parity: the trust panel must see the same fields
-- every other surface grades from (verification-grade.js), so a story
-- with two crossed sources reads «مصادر متعددة» there too — not
-- «غير مؤكد» while the card/box say otherwise.
create or replace function public.get_public_article_trust(p_article_id uuid,p_lang text default 'ar') returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; translation jsonb;
begin
  select jsonb_build_object(
    'id',a.id,'canonical_url','/news/'||a.id,'lang',a.lang,'source_language',coalesce(a.source_language,a.lang),
    'source_name',a.source_name,'source_url',case when private.trust_safe_url(a.url) then a.url when private.trust_safe_url(a.source_url) then a.source_url end,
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
end; $$;
revoke all on function public.get_public_article_trust(uuid,text) from public;
revoke all on function public.get_public_article_trust(uuid,text) from public;
grant execute on function public.get_public_article_trust(uuid,text) to anon,authenticated;
