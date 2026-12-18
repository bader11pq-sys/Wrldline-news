-- Standalone article RPC returns documented sources + image credit
-- (2026-12-18): the Worker rendered both, but this projection never
-- returned them, so «ما المصدر؟» fell back to one link and no credit line.
drop function if exists public.public_news_article(uuid);
create function public.public_news_article(p_id uuid)
 returns table(id uuid, title text, summary text, image_url text, author jsonb, lang text, category text, country text, event_country text, source_language text, source_name text, source_url text, url text, published_at timestamp with time zone, is_breaking boolean, verification text, correction_note text, corrected_at timestamp with time zone, audience_lane text, content_type text, received_at timestamp with time zone, gate_reason text, sources jsonb, image_credit text)
 language sql stable security definer set search_path to 'pg_catalog'
as $function$
  select a.id, left(a.title::text, 1000), left(a.summary::text, 12000),
    left(a.image_url::text, 4096), to_jsonb(a.author), a.lang::text, a.category::text,
    a.country::text, a.event_country::text, a.source_language::text,
    left(a.source_name::text, 300), left(a.source_url::text, 4096), left(a.url::text, 4096),
    a.published_at::timestamptz, a.is_breaking, a.verification::text,
    left(a.correction_note::text, 4000), a.corrected_at::timestamptz,
    a.audience_lane::text, a.content_type::text, a.received_at::timestamptz, a.gate_reason::text,
    coalesce(a.sources,'[]'::jsonb), left(a.image_credit::text,600)
  from public.articles a
  where a.id = p_id and a.editorial_status = 'published'
    and a.published_at is not null and a.published_at <= now()
  limit 1;
$function$;
revoke all on function public.public_news_article(uuid) from public;
grant execute on function public.public_news_article(uuid) to anon, authenticated, service_role;
