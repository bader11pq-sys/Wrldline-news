-- Reader feedback on a published article: one anonymous useful / not useful vote.
-- No reader identifier, session, cookie, IP or user agent is stored with a vote;
-- the public writer is the article-feedback edge function, which rate limits on
-- hashed buckets and never forwards the request address into this table.
create table if not exists public.article_feedback (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  vote text not null check (vote in ('useful','not_useful')),
  locale text not null default 'ar' check (locale in ('ar','en')),
  created_at timestamptz not null default now()
);
create index if not exists article_feedback_article_idx on public.article_feedback(article_id, created_at desc);
create index if not exists article_feedback_created_idx on public.article_feedback(created_at);

alter table public.article_feedback enable row level security;
-- Nothing but the service role reads or writes votes. The public page never shows
-- a tally, and no visitor or signed-in reader has a policy on this table.
revoke all on public.article_feedback from public, anon, authenticated;
grant select, insert on public.article_feedback to service_role;

-- The newsroom's only view of the votes: bounded totals and the top articles.
create or replace function public.article_feedback_report(p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') not in ('editor','admin') then
    raise exception 'Editorial role required' using errcode='42501';
  end if;
  if p_days is null or p_days not in (1,7,30,90) then raise exception 'Choose 1, 7, 30 or 90 days'; end if;
  v_since := now()-make_interval(days=>p_days);
  return jsonb_build_object(
    'days',p_days,
    'generated_at',now(),
    'totals',coalesce((select jsonb_build_object(
        'useful',count(*) filter (where vote='useful'),
        'not_useful',count(*) filter (where vote='not_useful'),
        'votes',count(*))
      from public.article_feedback where created_at >= v_since),
      jsonb_build_object('useful',0,'not_useful',0,'votes',0)),
    'articles',coalesce((select jsonb_agg(to_jsonb(t)) from (
        select f.article_id,a.title,
          count(*) filter (where f.vote='useful') as useful,
          count(*) filter (where f.vote='not_useful') as not_useful,
          count(*) as votes
        from public.article_feedback f
        join public.articles a on a.id=f.article_id
        where f.created_at >= v_since
        group by f.article_id,a.title
        order by count(*) desc,f.article_id
        limit 25) t),'[]'::jsonb));
end;
$$;
revoke all on function public.article_feedback_report(integer) from public, anon, authenticated;
grant execute on function public.article_feedback_report(integer) to authenticated;
