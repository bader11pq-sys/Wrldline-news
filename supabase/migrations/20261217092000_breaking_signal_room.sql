-- Breaking-signal room (غرفة الرصد المتقاطع): cross-layer signal watching.
--
-- Signals arrive in three layers — primary (official record of the event),
-- independent (corroborating source), silent (indirect trace: market move,
-- airspace thinning) — and are grouped into candidates. A candidate only
-- becomes ready_for_editor when different layers from different domains
-- cross on it; nothing here publishes anything. Publishing stays an
-- editorial act that links article_id and sets status='published'.
--
-- Tables are closed: RLS enabled with NO public policies and no grants to
-- anon/authenticated. The only public surface is the SECURITY DEFINER
-- read RPC public_breaking_candidates(). Writes happen through the
-- Management API / service role (editorial-desk/signal_watch.py), which
-- bypass RLS. Score/status derivation mirrors editorial-desk/signal_logic.py.

create table if not exists public.breaking_candidates (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique,
  title_ar text,
  title_en text,
  event_type text not null,
  place_name text,
  country text,
  country_code text,
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  layer_count integer not null default 0 check (layer_count >= 0),
  signal_count integer not null default 0 check (signal_count >= 0),
  domain_count integer not null default 0 check (domain_count >= 0),
  score numeric(6,2) not null default 0 check (score >= 0 and score <= 100),
  status text not null default 'watching'
    check (status in ('watching','crossing','ready_for_editor','published','dismissed')),
  article_id uuid references public.articles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.breaking_signals (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid references public.breaking_candidates(id) on delete cascade,
  fingerprint text not null,
  layer text not null check (layer in ('primary','independent','silent')),
  event_type text not null,
  place_name text,
  country text,
  country_code text,
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  source_name text not null,
  source_url text,
  source_domain text not null,
  title text not null,
  detail text,
  signal_at timestamptz not null,
  detected_at timestamptz not null default now(),
  external_id text,
  raw jsonb not null default '{}'::jsonb,
  article_id uuid references public.articles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- One signal per external record per domain: re-running a watcher is a no-op.
create unique index if not exists breaking_signals_domain_external_uidx
  on public.breaking_signals (source_domain, external_id)
  where external_id is not null;
create index if not exists breaking_signals_candidate_idx
  on public.breaking_signals (candidate_id, signal_at desc);
create index if not exists breaking_signals_fingerprint_idx
  on public.breaking_signals (fingerprint);
create index if not exists breaking_signals_signal_at_idx
  on public.breaking_signals (signal_at desc);
create index if not exists breaking_candidates_status_last_seen_idx
  on public.breaking_candidates (status, last_seen_at desc);

alter table public.breaking_candidates enable row level security;
alter table public.breaking_signals enable row level security;
-- No policies on purpose: anon/authenticated get nothing directly.
revoke all on table public.breaking_candidates from public, anon, authenticated;
revoke all on table public.breaking_signals from public, anon, authenticated;

-- Recompute one candidate's counts/score/status from its signals.
-- Mirrors signal_logic.crossing_score()/candidate_status():
--   distinct layers weigh primary 40 / independent 35 / silent 25,
--   each extra distinct domain +5 (cap +15), total capped at 100;
--   ready_for_editor needs >=2 layers AND >=2 domains AND score >= 65;
--   crossing needs >=2 layers or >=2 domains; else watching.
-- published/dismissed are editorial end-states and are never overwritten.
create or replace function public.refresh_breaking_candidate(p_candidate_id uuid)
returns public.breaking_candidates
language plpgsql
security definer
set search_path = public
as $$
declare
  v_layers integer;
  v_domains integer;
  v_signals integer;
  v_score numeric(6,2);
  v_first timestamptz;
  v_last timestamptz;
  v_row public.breaking_candidates;
begin
  select count(distinct layer),
         count(distinct nullif(source_domain, '')),
         count(*),
         min(signal_at),
         max(signal_at),
         least(100,
           (case when bool_or(layer = 'primary') then 40 else 0 end)
           + (case when bool_or(layer = 'independent') then 35 else 0 end)
           + (case when bool_or(layer = 'silent') then 25 else 0 end)
           + case when count(distinct nullif(source_domain, '')) > 1
                  then least((count(distinct nullif(source_domain, '')) - 1) * 5, 15)
                  else 0 end)
    into v_layers, v_domains, v_signals, v_first, v_last, v_score
    from public.breaking_signals
   where candidate_id = p_candidate_id;

  update public.breaking_candidates c
     set layer_count = coalesce(v_layers, 0),
         domain_count = coalesce(v_domains, 0),
         signal_count = coalesce(v_signals, 0),
         score = coalesce(v_score, 0),
         first_seen_at = coalesce(v_first, c.first_seen_at),
         last_seen_at = coalesce(v_last, c.last_seen_at),
         status = case
           when c.status in ('published','dismissed') then c.status
           when coalesce(v_layers,0) >= 2 and coalesce(v_domains,0) >= 2
                and coalesce(v_score,0) >= 65 then 'ready_for_editor'
           when coalesce(v_layers,0) >= 2 or coalesce(v_domains,0) >= 2 then 'crossing'
           else 'watching'
         end,
         updated_at = now()
   where c.id = p_candidate_id
  returning c.* into v_row;
  return v_row;
end;
$$;

-- Refresh every non-terminal candidate (e.g. after a backfill).
create or replace function public.refresh_breaking_candidates()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_n integer := 0;
begin
  for v_id in
    select id from public.breaking_candidates
     where status not in ('published','dismissed')
  loop
    perform public.refresh_breaking_candidate(v_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- Keep candidate aggregates honest whenever signals change, whoever wrote them.
create or replace function public.breaking_signals_refresh_candidate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT','UPDATE') and new.candidate_id is not null then
    perform public.refresh_breaking_candidate(new.candidate_id);
  end if;
  if tg_op in ('UPDATE','DELETE') and old.candidate_id is not null
     and (tg_op = 'DELETE' or old.candidate_id is distinct from new.candidate_id) then
    perform public.refresh_breaking_candidate(old.candidate_id);
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists breaking_signals_refresh on public.breaking_signals;
create trigger breaking_signals_refresh
  after insert or update or delete on public.breaking_signals
  for each row execute function public.breaking_signals_refresh_candidate();

-- Public read surface for the signal room: recent candidates (dismissed
-- hidden) with their signals as jsonb, strongest crossing first.
create or replace function public.public_breaking_candidates(p_hours integer default 24)
returns table (
  id uuid,
  fingerprint text,
  title_ar text,
  title_en text,
  event_type text,
  place_name text,
  country text,
  country_code text,
  latitude double precision,
  longitude double precision,
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  layer_count integer,
  signal_count integer,
  domain_count integer,
  score numeric,
  status text,
  article_id uuid,
  signals jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.fingerprint, c.title_ar, c.title_en, c.event_type,
         c.place_name, c.country, c.country_code, c.latitude, c.longitude,
         c.first_seen_at, c.last_seen_at, c.layer_count, c.signal_count,
         c.domain_count, c.score, c.status, c.article_id,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', s.id,
                    'layer', s.layer,
                    'event_type', s.event_type,
                    'place_name', s.place_name,
                    'country', s.country,
                    'country_code', s.country_code,
                    'latitude', s.latitude,
                    'longitude', s.longitude,
                    'source_name', s.source_name,
                    'source_url', s.source_url,
                    'source_domain', s.source_domain,
                    'title', s.title,
                    'detail', s.detail,
                    'signal_at', s.signal_at,
                    'detected_at', s.detected_at,
                    'external_id', s.external_id,
                    'article_id', s.article_id
                  ) order by s.signal_at desc)
             from public.breaking_signals s
            where s.candidate_id = c.id
         ), '[]'::jsonb)
    from public.breaking_candidates c
   where c.status <> 'dismissed'
     and c.last_seen_at >= now() - make_interval(hours => least(greatest(coalesce(p_hours, 24), 1), 168))
   order by c.score desc, c.last_seen_at desc
   limit 200;
$$;

revoke all on function public.refresh_breaking_candidate(uuid) from public, anon, authenticated;
revoke all on function public.refresh_breaking_candidates() from public, anon, authenticated;
revoke all on function public.breaking_signals_refresh_candidate() from public, anon, authenticated;
revoke all on function public.public_breaking_candidates(integer) from public;
grant execute on function public.public_breaking_candidates(integer) to anon, authenticated;

comment on table public.breaking_candidates is
  'Breaking-signal room candidates: grouped cross-layer signals awaiting an editor. Never auto-published.';
comment on table public.breaking_signals is
  'Individual primary/independent/silent signals; unique per (source_domain, external_id).';
