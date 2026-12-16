-- Ten developments #1 (live event) and #9 (Ask WRLDLINE).
-- Additive and idempotent: safe to re-run. No seed data in this migration;
-- editors create events/questions answers with service_role only (see
-- docs/ten-live-ask-editorial.md). Public clients get read-only access to
-- live events and insert-only access to reader questions.

-- ---------------------------------------------------------------------------
-- #1 Live events
-- ---------------------------------------------------------------------------
create table if not exists public.ten_live_events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (char_length(slug) between 3 and 120 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_ar text not null check (char_length(btrim(title_ar)) between 3 and 300),
  title_en text check (title_en is null or char_length(btrim(title_en)) between 3 and 300),
  summary_ar text check (summary_ar is null or char_length(summary_ar) <= 2000),
  summary_en text check (summary_en is null or char_length(summary_en) <= 2000),
  status text not null default 'active' check (status in ('active', 'closed')),
  category text check (category is null or char_length(category) <= 80),
  country text check (country is null or char_length(country) <= 120),
  image_url text check (image_url is null or (char_length(image_url) <= 2048 and image_url ~ '^https://[^[:space:]]+$')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ten_live_event_updates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.ten_live_events(id) on delete cascade,
  headline_ar text not null check (char_length(btrim(headline_ar)) between 3 and 500),
  headline_en text check (headline_en is null or char_length(btrim(headline_en)) between 3 and 500),
  body_ar text check (body_ar is null or char_length(body_ar) <= 8000),
  body_en text check (body_en is null or char_length(body_en) <= 8000),
  what_changed_ar text check (what_changed_ar is null or char_length(what_changed_ar) <= 1000),
  what_changed_en text check (what_changed_en is null or char_length(what_changed_en) <= 1000),
  source_name text check (source_name is null or char_length(source_name) <= 300),
  source_url text check (source_url is null or (char_length(source_url) <= 2048 and source_url ~ '^https?://[^[:space:]]+$')),
  -- Optional link to one of our own edited stories. The trigger below
  -- enforces source_name = 'WRLDLINE NEWS' and editorial_status =
  -- 'published', so an RSS-archive row can never be attached to a live event.
  article_id uuid references public.articles(id) on delete set null,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- #9 Reader questions ("Ask WRLDLINE")
-- The honeypot field exists only in the form; it is never sent or stored.
-- ---------------------------------------------------------------------------
create table if not exists public.ten_reader_questions (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(btrim(question)) between 10 and 500),
  topic text check (topic is null or topic in
    ('politics', 'economy', 'rights', 'society', 'science', 'culture', 'other')),
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  contact_email text check (contact_email is null or
    (char_length(contact_email) <= 254 and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  status text not null default 'new' check (status in ('new', 'answered', 'rejected')),
  answer_ar text check (answer_ar is null or char_length(answer_ar) <= 8000),
  answer_en text check (answer_en is null or char_length(answer_en) <= 8000),
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ten_reader_questions_answered_consistent check (
    (status = 'answered' and answered_at is not null
      and (nullif(btrim(coalesce(answer_ar, '')), '') is not null
        or nullif(btrim(coalesce(answer_en, '')), '') is not null))
    or (status <> 'answered' and answered_at is null
      and answer_ar is null and answer_en is null)
  ),
  -- Basic link-spam guard at the database layer (client checks are UX only):
  -- reject a question containing three or more links.
  constraint ten_reader_questions_link_limit check (
    question !~* '(https?://|www\.)[^[:space:]]*[[:space:]].*(https?://|www\.)[^[:space:]]*[[:space:]].*(https?://|www\.)'
  )
);

-- Column guards for re-runs against a partially-created schema.
alter table public.ten_live_events add column if not exists title_en text;
alter table public.ten_live_events add column if not exists summary_ar text;
alter table public.ten_live_events add column if not exists summary_en text;
alter table public.ten_live_events add column if not exists category text;
alter table public.ten_live_events add column if not exists country text;
alter table public.ten_live_events add column if not exists image_url text;
alter table public.ten_live_event_updates add column if not exists what_changed_ar text;
alter table public.ten_live_event_updates add column if not exists what_changed_en text;
alter table public.ten_live_event_updates add column if not exists article_id uuid;
alter table public.ten_reader_questions add column if not exists contact_email text;
alter table public.ten_reader_questions add column if not exists answer_ar text;
alter table public.ten_reader_questions add column if not exists answer_en text;
alter table public.ten_reader_questions add column if not exists answered_at timestamptz;

create index if not exists ten_live_events_status_updated_idx
  on public.ten_live_events (status, updated_at desc);
create index if not exists ten_live_event_updates_event_published_idx
  on public.ten_live_event_updates (event_id, published_at desc);
create index if not exists ten_reader_questions_status_created_idx
  on public.ten_reader_questions (status, created_at desc);
create index if not exists ten_reader_questions_answered_idx
  on public.ten_reader_questions (answered_at desc) where status = 'answered';

-- Keep updated_at honest on live events.
create or replace function public.ten_touch_updated_at()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.ten_touch_updated_at() from public, anon, authenticated;
drop trigger if exists ten_live_events_touch_updated_at on public.ten_live_events;
create trigger ten_live_events_touch_updated_at
  before update on public.ten_live_events
  for each row execute function public.ten_touch_updated_at();

-- Editorial filter, enforced in the database: an update may only reference
-- one of our own edited, published stories (never the RSS archive).
create or replace function public.ten_live_update_article_guard()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if new.article_id is not null and not exists (
    select 1 from public.articles a
    where a.id = new.article_id
      and a.source_name = 'WRLDLINE NEWS'
      and a.editorial_status = 'published'
  ) then
    raise exception 'ten_live_event_updates.article_id must reference a published WRLDLINE NEWS article';
  end if;
  return new;
end $$;
revoke all on function public.ten_live_update_article_guard() from public, anon, authenticated;
drop trigger if exists ten_live_event_updates_article_guard on public.ten_live_event_updates;
create trigger ten_live_event_updates_article_guard
  before insert or update of article_id on public.ten_live_event_updates
  for each row execute function public.ten_live_update_article_guard();

-- ---------------------------------------------------------------------------
-- Row level security and privileges
-- ---------------------------------------------------------------------------
alter table public.ten_live_events enable row level security;
alter table public.ten_live_event_updates enable row level security;
alter table public.ten_reader_questions enable row level security;

-- Live events: public read of published states (active now, closed as an
-- archive), no public write at all. Writes are service_role only, which
-- bypasses RLS; no insert/update/delete policy exists for anon/authenticated.
revoke all on public.ten_live_events from public, anon, authenticated;
revoke all on public.ten_live_event_updates from public, anon, authenticated;
grant select on public.ten_live_events to anon, authenticated;
grant select on public.ten_live_event_updates to anon, authenticated;
grant all on public.ten_live_events to service_role;
grant all on public.ten_live_event_updates to service_role;

drop policy if exists ten_live_events_public_read on public.ten_live_events;
create policy ten_live_events_public_read on public.ten_live_events
  for select to anon, authenticated
  using (status in ('active', 'closed'));

drop policy if exists ten_live_event_updates_public_read on public.ten_live_event_updates;
create policy ten_live_event_updates_public_read on public.ten_live_event_updates
  for select to anon, authenticated
  using (
    published_at <= now()
    and exists (
      select 1 from public.ten_live_events e
      where e.id = ten_live_event_updates.event_id
        and e.status in ('active', 'closed')
    )
  );

-- Reader questions: anon may INSERT a fresh, unanswered question and nothing
-- else. There is deliberately NO select policy on the base table and select
-- is revoked, so contact_email can never be read back through PostgREST.
-- Column-level insert grant stops anon supplying id/created_at. Answer
-- columns are grantable only so the policy below can pin them to null;
-- any non-null answer is rejected by RLS (and by the consistency check).
revoke all on public.ten_reader_questions from public, anon, authenticated;
grant insert (question, topic, lang, contact_email, status,
              answer_ar, answer_en, answered_at)
  on public.ten_reader_questions to anon;
grant all on public.ten_reader_questions to service_role;

drop policy if exists ten_reader_questions_anon_insert on public.ten_reader_questions;
create policy ten_reader_questions_anon_insert on public.ten_reader_questions
  for insert to anon
  with check (
    status = 'new'
    and answer_ar is null
    and answer_en is null
    and answered_at is null
    and char_length(btrim(question)) between 10 and 500
    and lang in ('ar', 'en')
  );

-- Public answered questions go through this view only. It exposes no
-- contact_email (and no status/created_at), and only answered rows.
-- security_barrier prevents predicate/function leakage tricks; the view is
-- intentionally not security_invoker, because anon has no table select.
create or replace view public.ten_reader_questions_public
with (security_barrier = true) as
  select id, question, topic, lang, answer_ar, answer_en, answered_at
  from public.ten_reader_questions
  where status = 'answered' and answered_at is not null;

revoke all on public.ten_reader_questions_public from public, anon, authenticated;
grant select on public.ten_reader_questions_public to anon, authenticated;
grant select on public.ten_reader_questions_public to service_role;

notify pgrst, 'reload schema';
