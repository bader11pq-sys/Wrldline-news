-- Restores the four-column projection the Worker shipped with before the
-- English alternate existed. The Worker tolerates either shape: a row without
-- has_english simply gets no alternate.
drop function if exists public.public_news_sitemap_recent(integer, integer);

create function public.public_news_sitemap_recent(p_hours integer default 48, p_limit integer default 1000)
returns table(id uuid, title text, lang text, published_at timestamptz)
language sql
stable
security definer
set search_path to 'pg_catalog'
as $function$
  select a.id, left(a.title::text,1000), a.lang::text, a.published_at::timestamptz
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
