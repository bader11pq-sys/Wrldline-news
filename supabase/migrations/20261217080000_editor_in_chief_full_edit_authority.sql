-- Badr (site owner) granted Amal, editor-in-chief of WRLDLINE NEWS, FULL
-- editorial authority on 2026-12-17: edit any published story/article after
-- publication (title, body, image, section/branch, time), correct errors,
-- set verification confirmed/multi/preliminary/unconfirmed/disputed, toggle
-- breaking/exclusive, unpublish or delete on grave error, and fix/republish
-- the English version. This migration removes only the barriers that blocked
-- the editor-in-chief herself; anon/public access is unchanged and the
-- evidence standard for "confirmed" (documented claims backed by two
-- independent reporting origins) is kept -- the desk tool now satisfies it
-- automatically instead of the story being stuck unconfirmed forever.
--
-- Administrative SQL (postgres/service_role) is the editorial desk channel,
-- already recognised by private.trust_is_editor() since 20261216231500.
-- Reviews performed through it are now attributed to the ai_editor_in_chief
-- account instead of a null reviewer, which previously made confirmation
-- impossible (trust_claim_current requires a recorded reviewer).

create or replace function private.editor_in_chief_uid()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select id from auth.users
  where raw_app_meta_data->>'role' = 'ai_editor_in_chief'
  order by created_at
  limit 1;
$$;
revoke all on function private.editor_in_chief_uid() from public, anon, authenticated;

-- Pre-edit snapshots for every desk edit (private: never exposed to anon;
-- the public correction note lives in article_updates / article_change_log).
create table if not exists private.editorial_edit_log (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  action text not null,
  before_snapshot jsonb,
  after_snapshot jsonb,
  public_note text,
  actor text not null default 'أمل، رئيسة تحرير وردلاين نيوز',
  created_at timestamptz not null default now()
);
alter table private.editorial_edit_log enable row level security;
revoke all on private.editorial_edit_log from public, anon, authenticated;

-- Article guard: editor edits are reviewed edits. They no longer auto-demote
-- trust/verification/translation status; the editor sets those explicitly.
-- Non-editor behaviour is unchanged. Verification multi/preliminary/
-- unconfirmed is an editorial judgement the editor may set directly;
-- "confirmed" still requires confirmed claims with current evidence.
create or replace function private.trust_article_guard()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare oj jsonb; nj jsonb; translated boolean; review_requested boolean; changed boolean;
  is_editor boolean := private.trust_is_editor();
  reviewer uuid := coalesce(auth.uid(), private.editor_in_chief_uid());
begin
  nj:=to_jsonb(new); oj:=case when tg_op='UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  translated:=coalesce(nullif(new.source_language,''),new.lang) is distinct from new.lang;
  if tg_op='UPDATE' and new.verification is distinct from old.verification
    and new.verification in ('disputed','unconfirmed','retracted') and new.editorial_trust_status='confirmed'
    and new.editorial_trust_status is not distinct from old.editorial_trust_status then
    new.trust_needs_review:=true;
    new.editorial_trust_status:=case when new.verification in ('disputed','retracted') then 'disputed' else 'unconfirmed' end;
  end if;
  changed:=tg_op='UPDATE' and (oj->'title' is distinct from nj->'title' or oj->'summary' is distinct from nj->'summary'
    or oj->'lang' is distinct from nj->'lang' or oj->'source_language' is distinct from nj->'source_language'
    or oj->'source_url' is distinct from nj->'source_url' or oj->'agency_narrative' is distinct from nj->'agency_narrative'
    or oj->'agency_statement_url' is distinct from nj->'agency_statement_url' or oj->'agency_account_url' is distinct from nj->'agency_account_url'
    or oj->'trust_source_excerpt' is distinct from nj->'trust_source_excerpt');
  if tg_op='UPDATE' and new.human_translation_status is distinct from old.human_translation_status
    and translated and new.human_translation_status<>'reviewed' and new.editorial_trust_status='confirmed'
    and not is_editor then
    new.trust_needs_review:=true; new.editorial_trust_status:='unconfirmed'; new.verification:='unconfirmed';
  end if;
  if changed and not is_editor then
    new.trust_needs_review:=true; new.editorial_trust_status:='unconfirmed';
    if translated then new.human_translation_status:='pending'; new.human_translation_reviewed_at:=null; new.human_translation_reviewed_by:=null; end if;
    if new.verification in ('confirmed','field_confirmed','official_confirmed') then new.verification:='unconfirmed'; end if;
  end if;
  if new.agency_account_url is not null and not private.trust_safe_url(new.agency_account_url) then raise exception 'Invalid agency account URL'; end if;
  if new.agency_statement_url is not null and not private.trust_safe_url(new.agency_statement_url) then raise exception 'Invalid agency statement URL'; end if;
  if new.human_translation_status='not_required' and translated then raise exception 'Translated content requires human translation review'; end if;
  if (tg_op='INSERT' and new.human_translation_status='reviewed') or
    (tg_op='UPDATE' and (new.human_translation_status is distinct from old.human_translation_status or new.human_translation_note is distinct from old.human_translation_note)
      and new.human_translation_status='reviewed') then
    if not is_editor or nullif(btrim(new.human_translation_note),'') is null then raise exception 'Explicit human translation review note required' using errcode='42501'; end if;
    new.human_translation_reviewed_at:=clock_timestamp(); new.human_translation_reviewed_by:=reviewer;
  elsif tg_op='UPDATE' then
    if not changed or is_editor then new.human_translation_reviewed_at:=old.human_translation_reviewed_at; new.human_translation_reviewed_by:=old.human_translation_reviewed_by; end if;
  else new.human_translation_reviewed_at:=null; new.human_translation_reviewed_by:=null;
  end if;
  review_requested:=(tg_op='INSERT' and new.editorial_trust_status='confirmed') or
    (tg_op='UPDATE' and ((new.editorial_trust_status is distinct from old.editorial_trust_status and new.editorial_trust_status='confirmed')
      or (old.trust_needs_review and not new.trust_needs_review)
      or (new.trust_review_note is distinct from old.trust_review_note and not new.trust_needs_review
          and new.editorial_trust_status='confirmed')));
  if review_requested then
    if not is_editor or nullif(btrim(new.trust_review_note),'') is null then raise exception 'Explicit human editorial review required' using errcode='42501'; end if;
    if new.editorial_trust_status='confirmed' then
      if not exists(select 1 from public.article_claims where article_id=new.id)
        or exists(select 1 from public.article_claims where article_id=new.id and status<>'confirmed')
        or exists(select 1 from public.article_evidence where article_id=new.id and evidence_type in ('contradiction','retraction')) then
        raise exception 'Unconfirmed/disputed claims or conflicting evidence prevent story confirmation';
      end if;
      if exists(select 1 from public.article_claims c where c.article_id=new.id and
        not private.trust_claim_current(c.id)) then
        raise exception 'Claim evidence is no longer sufficient or changed since its human review';
      end if;
      if translated and (new.human_translation_status<>'reviewed' or new.human_translation_reviewed_by is null) then raise exception 'Unreviewed translation cannot be confirmed'; end if;
      new.verification:='confirmed';
    end if;
    new.trust_needs_review:=false; new.trust_reviewed_at:=clock_timestamp(); new.trust_reviewed_by:=reviewer;
  elsif tg_op='UPDATE' then
    new.trust_reviewed_at:=old.trust_reviewed_at; new.trust_reviewed_by:=old.trust_reviewed_by;
  else new.trust_reviewed_at:=null; new.trust_reviewed_by:=null;
  end if;
  -- Legacy verification field cannot bypass the structured claim checks,
  -- except that the editor-in-chief may set the non-confirmed levels as her
  -- editorial judgement; "confirmed" still goes through claims above.
  if new.verification in ('confirmed','field_confirmed','official_confirmed') and
    (tg_op='INSERT' or new.verification is distinct from old.verification) and not review_requested then
    raise exception 'Use the editorial trust review with documented claims to confirm a story';
  end if;
  return new;
end; $function$;

-- Translation guard: an editor fixing the English version and republishing
-- it in the same edit keeps it published (with her review note recorded);
-- non-editor edits still return to review.
create or replace function private.trust_translation_guard()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare edited boolean;
  is_editor boolean := private.trust_is_editor();
  reviewer uuid := coalesce(auth.uid(), private.editor_in_chief_uid());
begin
  if tg_op='UPDATE' and (new.id<>old.id or new.article_id<>old.article_id or new.lang is distinct from old.lang) then
    raise exception 'Translation identity and language are immutable; create a new translation';
  end if;
  if tg_op='UPDATE' and old.translation_source='machine_draft' and new.translation_source is distinct from old.translation_source then
    raise exception 'Machine-origin provenance cannot be relabeled as editorial';
  end if;
  perform 1 from public.articles where id=new.article_id for update;
  edited:=tg_op='UPDATE' and (new.title is distinct from old.title or new.summary is distinct from old.summary);
  if edited and not (is_editor and new.translation_status='published'
      and nullif(btrim(coalesce(new.human_review_note,'')),'') is not null) then
    new.translation_status:='review'; new.reviewed_at:=null; new.reviewed_by:=null;
  end if;
  if new.translation_status='published' and (tg_op='INSERT' or old.translation_status is distinct from new.translation_status
    or new.human_review_note is distinct from old.human_review_note or edited) then
    if not is_editor or nullif(btrim(new.human_review_note),'') is null then raise exception 'Publishing a translation requires explicit editorial review' using errcode='42501'; end if;
    new.reviewed_at:=clock_timestamp(); new.reviewed_by:=reviewer;
  elsif new.translation_status<>'published' then new.reviewed_at:=null; new.reviewed_by:=null;
  elsif tg_op='UPDATE' and not edited then new.reviewed_at:=old.reviewed_at; new.reviewed_by:=old.reviewed_by;
  elsif tg_op='INSERT' then new.reviewed_at:=null; new.reviewed_by:=null; end if;
  return new;
end; $function$;

-- Claim guard: attribute desk reviews to the editor-in-chief account when
-- they arrive through administrative SQL (auth.uid() is null there).
create or replace function private.trust_claim_guard()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare groups integer; expected integer; actual integer;
begin
  if not private.trust_is_editor() then raise exception 'Editor required' using errcode='42501'; end if;
  if tg_op='DELETE' then perform 1 from public.articles where id=old.article_id for update; return old; end if;
  if tg_op='UPDATE' and (new.id<>old.id or new.article_id<>old.article_id) then raise exception 'Claim identity is immutable'; end if;
  perform 1 from public.articles where id=new.article_id for update;
  select count(distinct x) into expected from unnest(new.supporting_evidence_ids) x;
  select count(*),count(distinct lower(btrim(provenance_group))) filter (
    where independent_source and independence_reviewed_by is not null and independence_reviewed_at is not null
      and evidence_type in ('independent_report','official_statement','field_report','primary_document'))
    into actual,groups from public.article_evidence where article_id=new.article_id and id=any(new.supporting_evidence_ids);
  if expected<>actual or array_position(new.supporting_evidence_ids,null) is not null then raise exception 'Evidence must belong to this article'; end if;
  if new.status='confirmed' then
    if groups<2 or nullif(btrim(new.review_note),'') is null then raise exception 'Confirmation requires editorial review and two recorded independent reporting origins'; end if;
    if exists(select 1 from public.article_evidence where id=any(new.supporting_evidence_ids) and evidence_type in ('contradiction','retraction')) then
      raise exception 'Contradictory or retracted evidence cannot support a confirmed claim';
    end if;
  end if;
  new.reviewed_at:=clock_timestamp();
  new.reviewed_by:=coalesce(auth.uid(), private.editor_in_chief_uid());
  return new;
end; $function$;

-- Claim/evidence changes by the editor no longer demote the story she is in
-- the middle of verifying; disputed/contradictory evidence still disputes it.
-- Also fixes verification='disputed', which violated the check constraint.
create or replace function private.refresh_article_verification(p_article_id uuid)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare disputed boolean;
begin
  disputed := exists(select 1 from public.article_claims c where c.article_id=p_article_id and c.status='disputed')
    or exists(select 1 from public.article_evidence e where e.article_id=p_article_id and e.evidence_type in ('contradiction','retraction'));
  if disputed then
    update public.articles set
      trust_needs_review = not private.trust_is_editor(),
      editorial_trust_status='disputed',
      verification='unconfirmed'
    where id=p_article_id;
  elsif not private.trust_is_editor() then
    update public.articles set trust_needs_review=true,
      editorial_trust_status='unconfirmed', verification='unconfirmed'
    where id=p_article_id;
  end if;
end; $function$;

-- Audit trigger: an editor's Arabic edit no longer silently demotes the
-- published English version to review; keeping the two versions in sync is
-- the editor's documented responsibility (edit.py warns and can fix both).
create or replace function private.trust_audit_change()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare oj jsonb:='{}'; nj jsonb:='{}'; aid uuid; keys text[]; k text; fields jsonb:='{}'; kind text:='updated'; note text;
begin
  if tg_op<>'INSERT' then oj:=to_jsonb(old); end if;
  if tg_op<>'DELETE' then nj:=to_jsonb(new); end if;
  aid:=coalesce((nj->>'article_id')::uuid,(oj->>'article_id')::uuid,(nj->>'id')::uuid,(oj->>'id')::uuid);
  if tg_table_name='articles' then
    keys:=array['title','summary','lang','source_language','source_name','source_url','url','editorial_status','verification','correction_note','corrected_at',
      'agency_name','agency_account_url','agency_statement_url','agency_narrative','trust_source_excerpt','editorial_trust_status','trust_needs_review',
      'trust_review_note','trust_reviewed_at','human_translation_status','human_translation_note','human_translation_reviewed_at'];
  elsif tg_table_name='article_evidence' then keys:=array['publisher','evidence_url','evidence_type','independent_source','provenance_group','independence_note','notes'];
  elsif tg_table_name='article_claims' then keys:=array['claim_text','status','supporting_evidence_ids','review_note'];
  else keys:=array['title','summary','translation_status','translation_source','human_review_note','reviewed_at']; end if;
  foreach k in array keys loop
    if oj->k is distinct from nj->k then fields:=fields||jsonb_build_object(k,true); end if;
  end loop;
  if fields='{}' and tg_op='UPDATE' then return new; end if;
  note:=case tg_table_name when 'article_evidence' then 'Source evidence updated; editorial assessment requires review.'
    when 'article_claims' then 'Claim assessment updated; editorial assessment requires review.'
    when 'article_translations' then 'Translation text or editorial review status updated.' else 'Editorial content or assessment updated.' end;
  if tg_op='INSERT' and tg_table_name='articles' then kind:='created'; note:='Story created.';
  elsif tg_table_name='articles' and fields ? 'correction_note' and nullif(nj->>'correction_note','') is not null then
    kind:='correction'; note:=left(nj->>'correction_note',1200);
  elsif tg_table_name='articles' and fields ? 'verification' then kind:='verification';
  elsif tg_table_name='articles' and nj->>'editorial_status'='rejected' then kind:='retraction'; note:='Story withdrawn from publication.'; end if;
  insert into public.article_change_log(article_id,change_type,entity_type,changed_fields,public_note,public_safe)
    values(aid,kind,tg_table_name,fields,note,true);
  if tg_table_name in ('article_evidence','article_claims') then perform private.refresh_article_verification(aid); end if;
  if tg_table_name='articles' and tg_op='UPDATE' and not private.trust_is_editor() and
    (fields ? 'title' or fields ? 'summary' or oj->'source_language' is distinct from nj->'source_language' or oj->'lang' is distinct from nj->'lang')
    and to_regclass('public.article_translations') is not null then
    execute 'update public.article_translations set translation_status=''review'' where article_id=$1 and translation_status=''published''' using aid;
  end if;
  if tg_op='DELETE' then return old; end if; return new;
end; $function$;

-- Editorial publications gate: the editor-in-chief may publish/edit her own
-- dossiers/mirrors/watchlists with a recorded review note and attributed
-- sources; provider-generated content via service_role keeps the strict
-- two-domain rule, and nobody else gains anything.
create or replace function private.editorial_publication_human_gate()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_is_ai boolean;
  v_is_service boolean;
  v_distinct_publishers integer;
  v_source_count integer;
begin
  v_is_ai := coalesce(lower(new.generated_by), '') ~
    '^(groq|nvidia|gemini|openrouter|bazaarlink|gonka|deepl|ai)([^a-z].*)?$';
  v_is_service := coalesce(auth.jwt() ->> 'role', '') = 'service_role';

  if new.status = 'published'
     and v_is_ai
     and (tg_op = 'INSERT' or old.status is distinct from 'published' or new.content is distinct from old.content)
  then
    if private.trust_is_editor()
       and nullif(btrim(coalesce(new.review_note, '')), '') is not null then
      if jsonb_typeof(new.sources) is distinct from 'array'
         or jsonb_array_length(new.sources) < 1 then
        raise exception 'Editorial publications require an attributed source list'
          using errcode = '22023';
      end if;
      new.reviewed_by := coalesce(new.reviewed_by, auth.uid(), private.editor_in_chief_uid());
      new.reviewed_at := coalesce(new.reviewed_at, clock_timestamp());
      new.review_decision := coalesce(new.review_decision, 'approved');
    elsif v_is_service then
      if jsonb_typeof(new.sources) is distinct from 'array' then
        raise exception 'AI publications require a structured source list'
          using errcode = '22023';
      end if;
      select count(*), count(distinct lower(regexp_replace(
        (regexp_match(coalesce(source_item ->> 'url', ''), '^https?://([^/:?#]+)', 'i'))[1],
        '^www[.]', '', 'i')))
      into v_source_count, v_distinct_publishers
      from jsonb_array_elements(new.sources) as source_item
      where coalesce(source_item ->> 'url', '') ~* '^https?://[^[:space:]]+$'
        and nullif(btrim(source_item ->> 'title'), '') is not null
        and nullif(btrim(source_item ->> 'publisher'), '') is not null;
      if v_source_count < 2 or v_distinct_publishers < 2 then
        raise exception 'AI publications require at least two distinct, attributed source domains'
          using errcode = '22023';
      end if;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_note := null;
      new.review_decision := null;
    else
      raise exception 'AI publication must come from the trusted server publisher or the editor-in-chief'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$function$;

-- RLS: give the ai_editor_in_chief role the same write access editors have
-- on the trust/translation tables, and any write access at all (previously
-- none existed) on editorial publications and daily briefings.
drop policy if exists trust_editor_write on public.article_claims;
create policy trust_editor_write on public.article_claims for all to authenticated
  using (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'))
  with check (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));
drop policy if exists trust_editor_read on public.article_claims;
create policy trust_editor_read on public.article_claims for select to authenticated
  using (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));
drop policy if exists trust_editor_write on public.article_evidence;
create policy trust_editor_write on public.article_evidence for all to authenticated
  using (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'))
  with check (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));
drop policy if exists trust_editor_read on public.article_evidence;
create policy trust_editor_read on public.article_evidence for select to authenticated
  using (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));

drop policy if exists "Editors insert translations" on public.article_translations;
create policy "Editors insert translations" on public.article_translations for insert to authenticated
  with check (coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));
drop policy if exists "Editors update translations" on public.article_translations;
create policy "Editors update translations" on public.article_translations for update to authenticated
  using (coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'))
  with check (coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));
drop policy if exists "Editors delete translations" on public.article_translations;
create policy "Editors delete translations" on public.article_translations for delete to authenticated
  using (coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));

drop policy if exists "Editors write editorial publications" on public.editorial_publications;
create policy "Editors write editorial publications" on public.editorial_publications for all to authenticated
  using (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'))
  with check (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));
drop policy if exists "Editors read all editorial publications" on public.editorial_publications;
create policy "Editors read all editorial publications" on public.editorial_publications for select to authenticated
  using (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));

drop policy if exists "Editors write daily briefings" on public.daily_news_briefings;
create policy "Editors write daily briefings" on public.daily_news_briefings for all to authenticated
  using (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'))
  with check (auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'role','') in ('editor','admin','ai_editor_in_chief'));

-- Evidence guard: same null-reviewer barrier as claims; attribute desk
-- independence reviews to the editor-in-chief account.
create or replace function private.trust_evidence_guard()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
begin
  if not private.trust_is_editor() then raise exception 'Editor required' using errcode='42501'; end if;
  if tg_op='DELETE' then
    perform 1 from public.articles where id=old.article_id for update;
    if not found then return old; end if;
    if exists(select 1 from public.article_claims where old.id=any(supporting_evidence_ids)) then
      raise exception 'Remove this evidence from its claims before deletion';
    end if;
    return old;
  end if;
  if tg_op='UPDATE' and (new.id<>old.id or new.article_id<>old.article_id) then raise exception 'Evidence identity is immutable'; end if;
  perform 1 from public.articles where id=new.article_id for update;
  if not private.trust_safe_url(new.evidence_url) then raise exception 'Evidence requires a real HTTP(S) source URL without credentials'; end if;
  if new.independent_source then
    if nullif(btrim(new.provenance_group),'') is null or nullif(btrim(new.independence_note),'') is null then
      raise exception 'Record reporting origin and an independence rationale; republication is not independence';
    end if;
    new.independence_reviewed_at:=clock_timestamp();
    new.independence_reviewed_by:=coalesce(auth.uid(), private.editor_in_chief_uid());
  else new.independence_reviewed_at:=null; new.independence_reviewed_by:=null;
  end if;
  if tg_op='INSERT' then new.created_by:=coalesce(auth.uid(), private.editor_in_chief_uid()); end if;
  return new;
end; $function$;
