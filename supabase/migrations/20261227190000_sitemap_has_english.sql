-- The news sitemap declares an English alternate only where a reviewed English
-- edition actually exists, so the projection has to say which stories have one.
-- A return type cannot change under CREATE OR REPLACE, so the function is
-- dropped and recreated with the same body plus the flag, and the same grants.
drop function if exists public.public_news_sitemap_recent(integer, integer);

create function public.public_news_sitemap_recent(p_hours integer default 48, p_limit integer default 1000)
returns table(id uuid, title text, lang text, published_at timestamptz, has_english boolean)
language sql
stable
security definer
set search_path to 'pg_catalog'
as $function$
  select a.id, left(a.title::text,1000), a.lang::text, a.published_at::timestamptz,
         exists (
           select 1 from public.article_translations t
            where t.article_id = a.id
              and t.lang = 'en'
              and t.translation_status = 'published'
              and coalesce(btrim(t.summary), '') <> ''
         ) as has_english
    from public.articles a
   where a.editorial_status = 'published'
     and a.published_at is not null
     and a.audience_lane in ('arabic','world')
     and a.published_at <= now()
     and a.published_at >= now() - make_interval(hours => greatest(1, least(coalesce(p_hours,48),168)))
   order by a.published_at desc, a.id asc
   limit greatest(1, least(coalesce(p_limit,1000),1000));
$function$;

grant execute on function public.public_news_sitemap_recent(integer, integer) to anon, authenticated, service_role;
