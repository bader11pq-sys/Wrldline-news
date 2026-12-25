-- Editorial feed: project the English edition that already exists.
--
-- ten_editorial_feed returned Arabic only, so the map card had no English to
-- prefer even in English mode. The article page already renders the English
-- edition for the same story; this projects it alongside the Arabic fields,
-- only where a published editorial English translation exists. Stories without
-- one keep title_en/summary_en null and the card marks them as pending rather
-- than showing Arabic silently in an English page.
--
-- No new translation and no new editorial claim: the values come from
-- public.article_translations, the same rows the article page reads.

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
  left join public.article_translations t
    on t.article_id = a.id and t.lang = 'en'
   and t.translation_status = 'published' and t.translation_source = 'editorial'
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
