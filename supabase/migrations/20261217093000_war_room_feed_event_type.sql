-- War room severity index needs the story's event type and stored risk level.
drop function if exists public.public_war_room_feed(timestamptz,timestamptz,int);
create function public.public_war_room_feed(
  p_from timestamptz default now() - interval '7 days',
  p_to timestamptz default now() + interval '1 day',
  p_limit int default 300
)
returns table (
  id uuid, title text, title_en text, summary text, category text,
  topics text[], country text, location_name text,
  latitude double precision, longitude double precision,
  image_url text, verification text, is_breaking boolean, is_exclusive boolean,
  published_at timestamptz, latest_update text, latest_update_at timestamptz,
  dossier_slug text, event_type text, risk_level text
)
language sql stable security definer set search_path = public
as $$
  select a.id, a.title, t.title, a.ai_summary, a.category, a.topics,
         coalesce(a.event_country, a.country), a.ai_location_name,
         a.ai_latitude, a.ai_longitude, a.image_url, a.verification,
         coalesce(a.is_breaking,false), coalesce(a.is_exclusive,false),
         a.published_at, u.body, u.created_at,
         (select ep.slug from editorial_publications ep
           where ep.section='dossier' and ep.status='published'
             and (ep.title ilike '%'||split_part(a.title,':',1)||'%'
                  or a.topics && array[ep.slug])
           order by ep.published_at desc limit 1),
         a.ai_event_type, a.ai_risk_level
  from articles a
  left join article_translations t
    on t.article_id=a.id and t.lang='en'
   and t.translation_status='published' and t.translation_source='editorial'
  left join lateral (
    select body, created_at from article_updates
    where article_id=a.id order by created_at desc limit 1
  ) u on true
  where a.editorial_status='published'
    and (a.author='غرفة تحرير وردلاين نيوز' or a.source_name='WRLDLINE NEWS')
    and a.ai_latitude is not null and a.ai_longitude is not null
    and a.ai_latitude between -90 and 90 and a.ai_longitude between -180 and 180
    and a.published_at >= p_from and a.published_at <= p_to
  order by a.published_at desc
  limit least(greatest(p_limit,1),500);
$$;
revoke all on function public.public_war_room_feed(timestamptz,timestamptz,int) from public;
grant execute on function public.public_war_room_feed(timestamptz,timestamptz,int) to anon, authenticated;
