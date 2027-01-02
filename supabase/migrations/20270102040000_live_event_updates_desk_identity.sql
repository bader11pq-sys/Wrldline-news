-- The live-event updates feed recognised only the English publisher label
-- ('WRLDLINE NEWS'). Desk-authored stories written under the Arabic desk
-- identity ('هيئة التحرير', author 'غرفة تحرير وردلاين نيوز') passed every other
-- editorial surface but were dropped here: the sync trigger deleted their row
-- and the article guard would have refused it. This widens the publisher test
-- to the registered desk identities and leaves the verification gate and the
-- RSS-archive guard exactly as they were.
create or replace function public.is_own_editorial_story(p_author text, p_source_name text)
returns boolean language sql immutable as $$
  select p_author = 'غرفة تحرير وردلاين نيوز'
      or upper(btrim(coalesce(p_source_name, ''))) in ('WRLDLINE NEWS', 'هيئة التحرير')
$$;
revoke all on function public.is_own_editorial_story(text, text) from public;
grant execute on function public.is_own_editorial_story(text, text) to anon, authenticated;

create or replace function public.ten_live_update_article_guard()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if new.article_id is not null and not exists (
    select 1 from public.articles a
    where a.id = new.article_id
      and public.is_own_editorial_story(a.author, a.source_name)
      and a.editorial_status = 'published'
  ) then
    raise exception 'ten_live_event_updates.article_id must reference a published WRLDLINE NEWS article';
  end if;
  return new;
end $$;
revoke all on function public.ten_live_update_article_guard() from public, anon, authenticated;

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
     and public.is_own_editorial_story(new.author, new.source_name)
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
    and public.is_own_editorial_story(a.author, a.source_name)
    and public.story_surface_gate(a.verification)
  order by u.published_at desc
  limit 100;
$$;
revoke all on function public.public_live_event_updates(uuid) from public;
grant execute on function public.public_live_event_updates(uuid) to anon, authenticated;

-- Backfill: re-run the sync for stories already tagged, so existing tags appear
-- without an editor re-saving each one.
update public.articles set live_event_slug = live_event_slug where live_event_slug is not null;
