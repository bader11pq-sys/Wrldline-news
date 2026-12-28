-- «مصادر متعددة» must stay «مصادر متعددة» everywhere.
--
-- set_article_credibility() is the desk's one-click credibility switch. It maps
-- the chosen status onto editorial_trust_status, which is the column the public
-- Worker renders the article badge from. That map still said
--   when 'multi' then 'confirmed'
-- from the days when the column only had confirmed/unconfirmed/disputed. The
-- multi grade was added later, so choosing «مصادر متعددة» stored
-- editorial_trust_status='confirmed' next to verification='multi': the desk and
-- the cards read multi, while the article page rendered «مؤكد» in both
-- editions. Found on 2026-12-28 on the Dahiyeh story 9d8af456, which is the only
-- row in that state.
--
-- The multi grade now keeps its own value. single and preliminary still store
-- 'unconfirmed' here, which is safe: the Worker falls through to verification
-- and renders مصدر واحد / أولي, never a stronger grade.
create or replace function public.set_article_credibility(p_article_id uuid, p_status text, p_note text default null::text) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'public' as $function$
declare
  v_status text := lower(btrim(coalesce(p_status,'')));
  v_trust text;
  v_row public.articles;
  v_wire constant text := '^https?://([a-z0-9-]+\.)*(reuters\.com|apnews\.com|afp\.com|bbc\.com|bbc\.co\.uk)(/|$)';
begin
  if not private.trust_is_editor() then raise exception 'Editor/admin required' using errcode='42501'; end if;
  if v_status not in ('confirmed','unconfirmed','disputed','single','multi','field_confirmed','official_confirmed','corrected','retracted','trusted_source') then
    raise exception 'Unknown credibility status' using errcode='22023';
  end if;
  if p_article_id is null then raise exception 'Article is required' using errcode='22023'; end if;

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
    when 'multi' then 'multi'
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

  if v_row.id is null then raise exception 'Article not found' using errcode='P0002'; end if;

  return jsonb_build_object(
    'article_id',v_row.id,
    'credibility_status',v_status,
    'editorial_trust_status',v_row.editorial_trust_status,
    'trust_needs_review',v_row.trust_needs_review,
    'trust_reviewed_at',v_row.trust_reviewed_at,
    'note_recorded',nullif(btrim(p_note),'') is not null
  );
end; $function$;

-- Repair the rows the old map left behind: a multi grade stored as confirmed.
-- Idempotent: after the first run the condition matches nothing.
update public.articles
   set editorial_trust_status = 'multi'
 where verification = 'multi'
   and editorial_trust_status = 'confirmed';
