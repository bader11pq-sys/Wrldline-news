-- Newsroom overview: count open review requests without the correlated NOT EXISTS.
--
-- The previous definition asked, for every request_changes note in the window, whether a
-- later note of another kind existed. That is a correlated subquery over the same table
-- per row, and it was the most expensive part of a function that runs against a
-- public.articles table of roughly 82k rows. The set-based form below computes, once per
-- article, the newest note of another kind, then counts the request_changes notes that
-- come after it. Same result, one pass, and it uses article_review_notes(article_id, created_at).

create or replace function public.editor_newsroom_overview(p_days integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public
as $$
declare
  d integer := greatest(1, least(coalesce(p_days, 30), 90));
  since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 90)));
  result jsonb;
begin
  if not private.trust_is_editor() then
    raise exception 'Editor/admin required' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'generated_at', now(),
    'window_days', d,
    'by_status', coalesce((select jsonb_object_agg(s, n) from (select editorial_status s, count(*) n from public.articles group by 1) x), '{}'::jsonb),
    'review_backlog', (select count(*) from public.articles where editorial_status in ('draft','review')),
    'needs_trust_review', (select count(*) from public.articles where editorial_status = 'published' and trust_needs_review),
    'published_by_trust', coalesce((select jsonb_object_agg(t, n) from (
        select coalesce(editorial_trust_status, 'unconfirmed') t, count(*) n from public.articles
        where editorial_status = 'published' and published_at >= since group by 1) x), '{}'::jsonb),
    'published_by_day', coalesce((select jsonb_agg(jsonb_build_object('day', dy, 'count', n) order by dy) from (
        select (published_at at time zone 'UTC')::date as dy, count(*) as n from public.articles
        where editorial_status = 'published' and published_at >= since and published_at <= now() group by 1) x), '[]'::jsonb),
    'changes_by_type', coalesce((select jsonb_object_agg(c, n) from (
        select change_type c, count(*) n from public.article_change_log where changed_at >= since group by 1) x), '{}'::jsonb),
    'story_updates_by_kind', coalesce((select jsonb_object_agg(k, n) from (
        select kind k, count(*) n from public.article_updates where created_at >= since group by 1) x), '{}'::jsonb),
    'translations_awaiting_review', coalesce((select count(*) from public.article_translations where translation_status = 'review'), 0),
    'open_review_requests', (
        select count(*)
        from public.article_review_notes n
        left join (
          select article_id, max(created_at) as last_other
          from public.article_review_notes
          where kind <> 'request_changes'
          group by article_id
        ) b on b.article_id = n.article_id
        where n.kind = 'request_changes'
          and n.created_at >= since
          and (b.last_other is null or n.created_at >= b.last_other))
  ) into result;
  return result;
end;
$$;

revoke all on function public.editor_newsroom_overview(integer) from public, anon;
grant execute on function public.editor_newsroom_overview(integer) to authenticated, service_role;

notify pgrst, 'reload schema';
