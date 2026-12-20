-- WRLDLINE · editorial degree «مؤكد من مصدر موثوق» (trusted single wire)
--
-- Why this migration exists
-- -------------------------
-- A single-source story from a top-tier independent wire (Reuters, AP, AFP,
-- BBC) could not be labelled: the legacy verification check allowed seven
-- values and had no trusted-source degree. Two further gaps are closed here
-- because they block the same editorial ladder:
--   * 'corrected' and 'retracted' are offered by the quick-switch RPC but were
--     rejected by articles_verification_check, so those two degrees failed at
--     the database;
--   * public.story_surface_gate() only let 'multi', 'confirmed' and
--     'official_confirmed' reach canonical surfaces, so a trusted-source story
--     would have been published and then dropped from the feeds and sitemap.
--
-- The trusted-source degree carries a hard evidence requirement: the wire's
-- own link must already be recorded on the article. That is what lets the
-- reader-facing badge name the wire every time it appears.
begin;

alter table public.articles drop constraint if exists articles_verification_check;
alter table public.articles add constraint articles_verification_check
  check (verification = any (array[
    'confirmed','official_confirmed','multi','single','preliminary',
    'unconfirmed','disputed','corrected','retracted','trusted_source'
  ]));

create or replace function public.story_surface_gate(p_verification text)
returns boolean language sql immutable set search_path = pg_catalog as $$
  select lower(coalesce(p_verification,'')) in ('multi','confirmed','official_confirmed','trusted_source')
$$;

create or replace function public.set_article_credibility(
  p_article_id uuid,
  p_status text,
  p_note text default null
) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  v_status text := lower(btrim(coalesce(p_status,'')));
  v_trust text;
  v_row public.articles;
  v_wire constant text := '^https?://([a-z0-9-]+\.)*(reuters\.com|apnews\.com|afp\.com|bbc\.com|bbc\.co\.uk)(/|$)';
begin
  if not private.trust_is_editor() then
    raise exception 'Editor/admin required' using errcode='42501';
  end if;
  if v_status not in ('confirmed','unconfirmed','disputed','single','multi','field_confirmed','official_confirmed','corrected','retracted','trusted_source') then
    raise exception 'Unknown credibility status' using errcode='22023';
  end if;
  if p_article_id is null then
    raise exception 'Article is required' using errcode='22023';
  end if;

  -- «مؤكد من مصدر موثوق» is only storable when the story itself records a
  -- Reuters/AP/AFP/BBC link, because the badge always prints that wire's name.
  if v_status = 'trusted_source' then
    if not exists (
      select 1 from public.articles a
       where a.id = p_article_id
         and (
           coalesce(a.source_url,'') ~* v_wire
           or exists (
             select 1 from jsonb_array_elements(case when jsonb_typeof(a.sources)='array' then a.sources else '[]'::jsonb end) s
              where coalesce(s->>1, s->>'url', s->>'source_url', s->>'href', s->>'link', '') ~* v_wire
           )
         )
    ) then
      raise exception 'Trusted-source grade needs a recorded Reuters/AP/AFP/BBC link' using errcode='22023';
    end if;
  end if;

  v_trust := case v_status
    when 'confirmed' then 'confirmed'
    when 'multi' then 'confirmed'
    when 'field_confirmed' then 'confirmed'
    when 'official_confirmed' then 'confirmed'
    when 'disputed' then 'disputed'
    when 'retracted' then 'disputed'
    when 'corrected' then 'unconfirmed'
    else 'unconfirmed'
  end;

  -- Transaction-local signals read by private.trust_article_guard. They cannot
  -- be set by a client directly: only this security-definer function does.
  perform set_config('wrldline.credibility_override','on',true);
  perform set_config('wrldline.credibility_status',v_status,true);

  update public.articles a
     set editorial_trust_status=v_trust,
         verification=v_status,
         trust_needs_review=false,
         trust_review_note=coalesce(nullif(btrim(p_note),''),a.trust_review_note)
   where a.id=p_article_id
  returning a.* into v_row;

  if v_row.id is null then
    raise exception 'Article not found' using errcode='P0002';
  end if;

  return jsonb_build_object(
    'article_id',v_row.id,
    'credibility_status',v_status,
    'editorial_trust_status',v_row.editorial_trust_status,
    'trust_needs_review',v_row.trust_needs_review,
    'trust_reviewed_at',v_row.trust_reviewed_at,
    'note_recorded',nullif(btrim(p_note),'') is not null
  );
end; $$;
revoke all on function public.set_article_credibility(uuid,text,text) from public,anon;
grant execute on function public.set_article_credibility(uuid,text,text) to authenticated;

comment on function public.set_article_credibility(uuid,text,text) is
  'Editor-only single-click credibility status. Records reviewer + audit entry; evidence links are optional except for trusted_source, which needs the wire link recorded on the article.';


-- Parity for the reader panel: get_public_article_trust() now returns the
-- documented source list, so the credibility panel grades a story from the same
-- facts as the card and the server badge instead of reading verification alone
-- and calling a two-source story «غير مؤكد».
create or replace function public.get_public_article_trust(p_article_id uuid,p_lang text default 'ar') returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; translation jsonb;
begin
  select jsonb_build_object(
    'id',a.id,'canonical_url','/news/'||a.id,'lang',a.lang,'source_language',coalesce(a.source_language,a.lang),
    'source_name',a.source_name,'source_url',case when private.trust_safe_url(a.url) then a.url when private.trust_safe_url(a.source_url) then a.source_url end,
    'sources',coalesce((select jsonb_agg(x.obj) from (select jsonb_build_object('name',coalesce(s->>'name',s->>0,''),'url',coalesce(s->>'url',s->>1,'')) obj from jsonb_array_elements(case when jsonb_typeof(a.sources)='array' then a.sources else '[]'::jsonb end) s where private.trust_safe_url(coalesce(s->>'url',s->>1,'')) limit 50) x),'[]'::jsonb),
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

commit;
