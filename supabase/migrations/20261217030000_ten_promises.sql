-- Feature 6 «وعد ومتابعة» (promise & follow-up tracker).
-- Additive and idempotent: safe to re-run. No seed rows are inserted here;
-- promises are entered editorially (service_role / dashboard) only when a
-- documented source and a checkable commitment exist. See
-- docs/ten-promises-editorial.md.
create table if not exists public.ten_promises (
  id uuid primary key default gen_random_uuid(),
  who_ar text not null check (length(trim(who_ar)) > 0),
  who_en text,
  promise_ar text not null check (length(trim(promise_ar)) > 0),
  promise_en text,
  promised_at date not null,
  due_at date,
  status text not null default 'pending'
    check (status in ('pending', 'fulfilled', 'broken', 'postponed')),
  source_name text,
  source_url text not null check (source_url ~ '^https?://'),
  verdict_ar text,
  verdict_en text,
  article_id uuid references public.articles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_at is null or due_at >= promised_at)
);

create index if not exists ten_promises_status_idx
  on public.ten_promises (status, promised_at desc);
create index if not exists ten_promises_due_idx
  on public.ten_promises (due_at)
  where due_at is not null;

create or replace function public.ten_promises_touch_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.ten_promises_touch_updated_at() from public, anon, authenticated;

drop trigger if exists ten_promises_touch_updated_at on public.ten_promises;
create trigger ten_promises_touch_updated_at
  before update on public.ten_promises
  for each row execute function public.ten_promises_touch_updated_at();

-- Public read-only. There are deliberately NO insert/update/delete grants or
-- policies for anon/authenticated: writes happen only through service_role
-- (which bypasses RLS) or the Supabase dashboard by an editor.
alter table public.ten_promises enable row level security;

revoke all on public.ten_promises from anon, authenticated;
grant select on public.ten_promises to anon, authenticated;

drop policy if exists "Public can read tracked promises" on public.ten_promises;
create policy "Public can read tracked promises"
  on public.ten_promises
  for select
  to anon, authenticated
  using (true);

notify pgrst, 'reload schema';
