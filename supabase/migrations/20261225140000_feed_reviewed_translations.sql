-- Editorial feed: project a reviewed English edition, not only an editorial one.
--
-- The first version of this projection required translation_source = 'editorial',
-- so a machine-origin translation that went through the review gate stayed
-- invisible to the map cards even after publication. The database already
-- enforces what matters: a translation reaches 'published' only through
-- private.trust_translation_guard, which demands an editor identity and a review
-- note and stamps reviewed_by/reviewed_at. This projects any published English
-- translation that carries that review, keeping editorial provenance preferred
-- when a story has both.
--
-- No new editorial claim: the values come from public.article_translations.

drop function if exists public.ten_editorial_feed(int,text,text);
create function public.ten_editorial_feed(
  p_limit int default 100, p_category text default null, p_country text default null
)
returns table (
  id uuid, title text, summary text, category text, event_country text,
  country text, ai_country_code text, source_name text, source_url text,
  published_at timestamptz, lang text, image_url text, verification text,
  verification_source_count int, verification_updated_at timestamptz,
  ai_latitude double precision, ai_longitude double precision,
  ai_location_name text, topics text[], is_breaking boolean,
  correction_note text, corrected_at timestamptz,
  live_event_slug text, dossier_slug text,
  title_en text, summary_en text
)
language sql stable security definer set search_path = public
as $$
  select a.id, a.title, a.summary, a.category, a.event_country,
         a.country, a.ai_country_code, a.source_name, a.source_url,
         a.published_at, a.lang, a.image_url, a.verification,
         a.verification_source_count, a.verification_updated_at,
         a.ai_latitude, a.ai_longitude, a.ai_location_name,
         a.topics, coalesce(a.is_breaking,false),
         a.correction_note, a.corrected_at, a.live_event_slug, a.dossier_slug,
         t.title, coalesce(t.ai_summary, t.summary)
  from public.articles a
  left join lateral (
    select tr.title, tr.summary, tr.ai_summary
    from public.article_translations tr
    where tr.article_id = a.id
      and tr.lang = 'en'
      and tr.translation_status = 'published'
      and (tr.translation_source = 'editorial' or nullif(btrim(tr.human_review_note), '') is not null)
    order by (tr.translation_source = 'editorial') desc, tr.published_at desc nulls last
    limit 1
  ) t on true
  where a.source_name = 'WRLDLINE NEWS'
    and a.editorial_status = 'published'
    and (p_category is null or a.category = p_category)
    and (p_country is null or a.event_country = p_country or a.country = p_country)
  order by a.published_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;
revoke all on function public.ten_editorial_feed(int,text,text) from public;
grant execute on function public.ten_editorial_feed(int,text,text) to anon, authenticated;
notify pgrst, 'reload schema';
