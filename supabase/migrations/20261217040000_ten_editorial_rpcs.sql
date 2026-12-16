-- Ten developments: additive read-only RPCs over edited WRLDLINE NEWS stories.
-- The articles table itself stays closed to anon; these SECURITY DEFINER
-- functions expose only published stories edited by WRLDLINE NEWS
-- (source_name = 'WRLDLINE NEWS'), never the RSS archive, never drafts.
-- Idempotent: create or replace + explicit revoke/grant.

create or replace function public.ten_editorial_feed(
  p_limit integer default 100,
  p_category text default null,
  p_country text default null
)
returns table (
  id uuid, title text, summary text, category text, event_country text,
  country text, ai_country_code text, source_name text, source_url text,
  published_at timestamptz, lang text, image_url text, verification text,
  verification_source_count integer, verification_updated_at timestamptz,
  ai_latitude double precision, ai_longitude double precision,
  ai_location_name text
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.title, a.summary, a.category, a.event_country,
         a.country, a.ai_country_code, a.source_name, a.source_url,
         a.published_at, a.lang, a.image_url, a.verification,
         a.verification_source_count, a.verification_updated_at,
         a.ai_latitude, a.ai_longitude, a.ai_location_name
  from public.articles a
  where a.source_name = 'WRLDLINE NEWS'
    and a.editorial_status = 'published'
    and (p_category is null or a.category = p_category)
    and (p_country is null or a.event_country = p_country or a.country = p_country)
  order by a.published_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;

create or replace function public.ten_article_context(p_id uuid)
returns table (
  id uuid, ten_why_it_matters_ar text, ten_why_it_matters_en text,
  ten_what_next_ar text, ten_what_next_en text, verification text,
  verification_source_count integer, verification_updated_at timestamptz,
  source_name text, source_url text
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.ten_why_it_matters_ar, a.ten_why_it_matters_en,
         a.ten_what_next_ar, a.ten_what_next_en, a.verification,
         a.verification_source_count, a.verification_updated_at,
         a.source_name, a.source_url
  from public.articles a
  where a.id = p_id
    and a.editorial_status = 'published';
$$;

create or replace function public.ten_quality_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with edited as (
    select * from public.articles
    where source_name = 'WRLDLINE NEWS' and editorial_status = 'published'
  ),
  today as (
    select * from edited
    where (published_at at time zone 'Asia/Riyadh')::date
        = (now() at time zone 'Asia/Riyadh')::date
  ),
  sections(key) as (
    values ('politics'),('rights'),('economy'),('world'),('security'),
           ('tech'),('science'),('society'),('culture'),('sports'),
           ('health'),('environment')
  )
  select jsonb_build_object(
    'generated_at', now(),
    'today_riyadh', (now() at time zone 'Asia/Riyadh')::date,
    'total_edited', (select count(*) from edited),
    'today_total', (select count(*) from today),
    'today_by_category', coalesce((
      select jsonb_object_agg(s.key, coalesce(c.n, 0))
      from sections s
      left join (select category, count(*) n from today group by category) c
        on c.category = s.key
    ), '{}'::jsonb),
    'missing_image', (select count(*) from edited where image_url is null or image_url = ''),
    'missing_source_url', (select count(*) from edited where source_url is null or source_url = ''),
    'missing_english', (select count(*) from edited e
      where not exists (
        select 1 from public.article_translations tr
        where tr.article_id = e.id and tr.lang = 'en'
          and tr.title is not null and tr.title <> ''
      )),
    'missing_why', (select count(*) from edited
      where ten_why_it_matters_ar is null or ten_why_it_matters_ar = ''),
    'gaps_today', coalesce((
      select jsonb_agg(s.key) from sections s
      where not exists (select 1 from today t where t.category = s.key)
    ), '[]'::jsonb),
    'latest_published_at', (select max(published_at) from edited)
  );
$$;

revoke all on function public.ten_editorial_feed(integer, text, text) from public;
revoke all on function public.ten_article_context(uuid) from public;
revoke all on function public.ten_quality_stats() from public;
grant execute on function public.ten_editorial_feed(integer, text, text) to anon, authenticated;
grant execute on function public.ten_article_context(uuid) to anon, authenticated;
grant execute on function public.ten_quality_stats() to anon, authenticated;
