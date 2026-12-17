-- Related coverage by shared topic words, not by section alone.
-- Same-category latest stories read as unrelated (Hormuz story followed by
-- Beirut/Huckabee items). Score candidates from the last 14 days by shared
-- significant title/summary tokens with the source story; require >=2.
begin;
create or replace function public.public_related_articles(p_id uuid, p_limit integer default 4)
returns table (id uuid, title text, image_url text, published_at timestamptz,
               category text, source_name text, audience_lane text)
language plpgsql stable security definer set search_path to 'pg_catalog'
as $function$
declare v_tokens text[];
begin
  select array_agg(distinct w) into v_tokens from (
    select regexp_split_to_table(
      regexp_replace(lower(coalesce(a.title,'') || ' ' || coalesce(a.summary,'')),
                     '[^a-z0-9\u0600-\u06FF]+', ' ', 'g'), '\s+') as w
    from public.articles a where a.id = p_id) t
  where length(w) >= 3 and w !~ '^[0-9]+$'
    and w not in ('في','من','الى','على','عن','ان','ما','لا','بعد','قبل','عند','بين','غير','اكثر','اول','خلال','ضد','حول','منذ','حتى','اذا','كما','لكن','هذا','هذه','ذلك','التي','الذي','مع','له','لها','به','بها','فيه','فيها','منه','منها','عليه','عليها','قال','قالت','اعلن','اعلنت','the','and','for','with','from','that','this','after','before','over','into','says','said','new');
  if v_tokens is null or array_length(v_tokens,1) < 2 then return; end if;
  return query
    select a.id, left(a.title::text,1000), left(a.image_url::text,4096),
           a.published_at::timestamptz, a.category::text,
           left(a.source_name::text,300), a.audience_lane::text
    from public.articles a
    cross join lateral (
      select count(distinct w) as shared from (
        select regexp_split_to_table(
          regexp_replace(lower(coalesce(a.title,'') || ' ' || coalesce(a.summary,'')),
                         '[^a-z0-9\u0600-\u06FF]+', ' ', 'g'), '\s+') as w) t
      where w = any(v_tokens)) s
    where a.editorial_status = 'published'
      and a.published_at is not null and a.published_at <= now()
      and a.published_at >= now() - interval '14 days'
      and a.audience_lane in ('arabic','world')
      and a.id <> p_id and s.shared >= 2
    order by s.shared desc, a.published_at desc, a.id asc
    limit greatest(1, least(coalesce(p_limit,4), 8));
end;
$function$;
comment on function public.public_related_articles(uuid, integer) is
  'Topic-related published stories: >=2 shared significant tokens, last 14 days.';
revoke all on function public.public_related_articles(uuid, integer) from public;
grant execute on function public.public_related_articles(uuid, integer) to anon, authenticated, service_role;
commit;
