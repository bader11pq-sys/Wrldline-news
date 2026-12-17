-- Canonical story surfaces (Badr's order 2026-12-17 09:34 Asia/Riyadh).
-- One article row is the single source of truth. Its section, Shorts and
-- news map read that row directly; the war room and the live-event file
-- amplify it only at crossed-or-above grades (multi / confirmed /
-- official_confirmed). Preliminary (and single/unconfirmed) stories stay
-- ordinary/breaking articles and never enter the war room or event file.
-- A correction written once on the article therefore reaches every surface
-- on its next read; no surface keeps its own copy of headline/body.

alter table public.articles
  add column if not exists live_event_slug text
    check (live_event_slug is null or live_event_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column if not exists dossier_slug text
    check (dossier_slug is null or dossier_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column if not exists live_event_what_changed_ar text
    check (live_event_what_changed_ar is null or char_length(live_event_what_changed_ar) <= 1000),
  add column if not exists live_event_what_changed_en text
    check (live_event_what_changed_en is null or char_length(live_event_what_changed_en) <= 1000);

create index if not exists articles_live_event_slug_idx
  on public.articles (live_event_slug) where live_event_slug is not null;

-- A linked update is a pointer to the canonical article, not a copy:
-- headline/body may be null when article_id carries them.
alter table public.ten_live_event_updates alter column headline_ar drop not null;
alter table public.ten_live_event_updates
  drop constraint if exists ten_live_event_updates_headline_or_article;
alter table public.ten_live_event_updates
  add constraint ten_live_event_updates_headline_or_article
  check (article_id is not null or char_length(btrim(coalesce(headline_ar,''))) between 3 and 500);
create unique index if not exists ten_live_event_updates_article_unique
  on public.ten_live_event_updates (article_id) where article_id is not null;

create or replace function public.story_surface_gate(p_verification text)
returns boolean language sql immutable set search_path = pg_catalog as $$
  select lower(coalesce(p_verification,'')) in ('multi','confirmed','official_confirmed')
$$;
revoke all on function public.story_surface_gate(text) from public;
grant execute on function public.story_surface_gate(text) to anon, authenticated;

-- Keep the event-file link in step with the article itself: publishing or
-- upgrading a crossed story with a live_event_slug links it; downgrading,
-- unpublishing or clearing the slug unlinks it. No editor copy step.
create or replace function public.sync_article_live_event_link()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_event uuid;
begin
  if new.live_event_slug is null then
    delete from public.ten_live_event_updates where article_id = new.id;
    return new;
  end if;
  select id into v_event from public.ten_live_events where slug = new.live_event_slug;
  if v_event is null then
    raise exception 'live_event_slug % has no ten_live_events row', new.live_event_slug;
  end if;
  if new.editorial_status = 'published'
     and new.source_name = 'WRLDLINE NEWS'
     and public.story_surface_gate(new.verification) then
    insert into public.ten_live_event_updates
      (event_id, article_id, headline_ar, headline_en, body_ar, body_en,
       what_changed_ar, what_changed_en, source_name, source_url, published_at)
    values
      (v_event, new.id, null, null, null, null,
       new.live_event_what_changed_ar, new.live_event_what_changed_en,
       'WRLDLINE NEWS', new.source_url, coalesce(new.published_at, now()))
    on conflict (article_id) where article_id is not null do update set
      event_id = excluded.event_id,
      headline_ar = null, headline_en = null, body_ar = null, body_en = null,
      what_changed_ar = excluded.what_changed_ar,
      what_changed_en = excluded.what_changed_en,
      source_url = excluded.source_url,
      published_at = excluded.published_at;
  else
    delete from public.ten_live_event_updates where article_id = new.id;
  end if;
  return new;
end $$;
revoke all on function public.sync_article_live_event_link() from public, anon, authenticated;
drop trigger if exists articles_sync_live_event_link on public.articles;
create trigger articles_sync_live_event_link
  after insert or update of verification, editorial_status, live_event_slug,
    live_event_what_changed_ar, live_event_what_changed_en, published_at, source_url
  on public.articles
  for each row execute function public.sync_article_live_event_link();

-- War room: same canonical article, grade gate applied, correction carried.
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
  dossier_slug text, event_type text, risk_level text,
  correction_note text, corrected_at timestamptz, live_event_slug text
)
language sql stable security definer set search_path = public
as $$
  select a.id, a.title, t.title, a.ai_summary, a.category, a.topics,
         coalesce(a.event_country, a.country), a.ai_location_name,
         a.ai_latitude, a.ai_longitude, a.image_url, a.verification,
         coalesce(a.is_breaking,false), coalesce(a.is_exclusive,false),
         a.published_at, u.body, u.created_at,
         coalesce(a.dossier_slug,
           (select ep.slug from editorial_publications ep
             where ep.section='dossier' and ep.status='published'
               and (ep.title ilike '%'||split_part(a.title,':',1)||'%'
                    or a.topics && array[ep.slug])
             order by ep.published_at desc limit 1)),
         a.ai_event_type, a.ai_risk_level,
         a.correction_note, a.corrected_at, a.live_event_slug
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
    and public.story_surface_gate(a.verification)
    and a.ai_latitude is not null and a.ai_longitude is not null
    and a.ai_latitude between -90 and 90 and a.ai_longitude between -180 and 180
    and a.published_at >= p_from and a.published_at <= p_to
  order by a.published_at desc
  limit least(greatest(p_limit,1),500);
$$;
revoke all on function public.public_war_room_feed(timestamptz,timestamptz,int) from public;
grant execute on function public.public_war_room_feed(timestamptz,timestamptz,int) to anon, authenticated;

-- News map / country pages: same canonical article, correction carried.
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
  live_event_slug text, dossier_slug text
)
language sql stable security definer set search_path = public
as $$
  select a.id, a.title, a.summary, a.category, a.event_country,
         a.country, a.ai_country_code, a.source_name, a.source_url,
         a.published_at, a.lang, a.image_url, a.verification,
         a.verification_source_count, a.verification_updated_at,
         a.ai_latitude, a.ai_longitude, a.ai_location_name,
         a.topics, coalesce(a.is_breaking,false),
         a.correction_note, a.corrected_at, a.live_event_slug, a.dossier_slug
  from public.articles a
  where a.source_name = 'WRLDLINE NEWS'
    and a.editorial_status = 'published'
    and (p_category is null or a.category = p_category)
    and (p_country is null or a.event_country = p_country or a.country = p_country)
  order by a.published_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;
revoke all on function public.ten_editorial_feed(int,text,text) from public;
grant execute on function public.ten_editorial_feed(int,text,text) to anon, authenticated;

-- Live-event file: headline/body/correction/grade always read from the
-- canonical article (and its editorial English), never from a stored copy.
-- Unlinked legacy rows and below-gate articles do not surface here.
create or replace function public.public_live_event_updates(p_event_id uuid)
returns table (
  id uuid, article_id uuid, headline_ar text, headline_en text,
  body_ar text, body_en text, what_changed_ar text, what_changed_en text,
  source_name text, source_url text, published_at timestamptz,
  verification text, correction_note text, corrected_at timestamptz,
  image_url text, category text
)
language sql stable security definer set search_path = public
as $$
  select u.id, a.id, a.title, t.title,
         coalesce(a.ai_summary, a.summary), coalesce(t.ai_summary, t.summary),
         u.what_changed_ar, u.what_changed_en,
         'WRLDLINE NEWS', a.source_url, u.published_at,
         a.verification, a.correction_note, a.corrected_at,
         a.image_url, a.category
  from public.ten_live_event_updates u
  join public.ten_live_events e on e.id = u.event_id and e.status in ('active','closed')
  join public.articles a on a.id = u.article_id
  left join public.article_translations t
    on t.article_id = a.id and t.lang = 'en'
   and t.translation_status = 'published' and t.translation_source = 'editorial'
  where u.event_id = p_event_id
    and u.published_at <= now()
    and a.editorial_status = 'published'
    and a.source_name = 'WRLDLINE NEWS'
    and public.story_surface_gate(a.verification)
  order by u.published_at desc
  limit 100;
$$;
revoke all on function public.public_live_event_updates(uuid) from public;
grant execute on function public.public_live_event_updates(uuid) to anon, authenticated;
