-- WRLDLINE · private owner-only reveal (additive)
--
-- What this adds:
--   * public.reveals       — the reveal copy, kept in data, never in the bundle.
--   * public.user_reveals  — one row per person the reveal is addressed to.
--
-- Privacy model (server-enforced, not client-side):
--   * Rows are created by the service role only. There is deliberately no INSERT
--     policy for authenticated, so a reader cannot create a reveal for themselves
--     and cannot create one for anybody else.
--   * A signed-in person may read only their own user_reveals row (auth.uid()).
--   * The copy is readable only by a person who already has a row for that key,
--     so a signed-in stranger cannot read the text at all.
--   * The only column a person may write is seen_at, and only on their own row.
--   * anon gets nothing: no grants, no policies.

begin;

create table if not exists public.reveals (
  reveal_key text primary key,
  copy jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.user_reveals (
  user_id uuid not null references auth.users (id) on delete cascade,
  reveal_key text not null references public.reveals (reveal_key) on delete cascade,
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, reveal_key)
);

alter table public.reveals enable row level security;
alter table public.user_reveals enable row level security;

-- Explicit, minimal client grants: read what the UI reads, write only seen_at.
revoke all on table public.reveals from anon;
revoke all on table public.user_reveals from anon;
revoke all on table public.reveals from authenticated;
revoke all on table public.user_reveals from authenticated;
grant select (reveal_key, copy, active) on table public.reveals to authenticated;
grant select (user_id, reveal_key, seen_at) on table public.user_reveals to authenticated;
grant update (seen_at) on table public.user_reveals to authenticated;

drop policy if exists "Reveal copy for its own addressee" on public.reveals;
create policy "Reveal copy for its own addressee" on public.reveals
  for select to authenticated
  using (
    active
    and exists (
      select 1 from public.user_reveals ur
      where ur.user_id = auth.uid() and ur.reveal_key = reveals.reveal_key
    )
  );

drop policy if exists "Read own reveal row" on public.user_reveals;
create policy "Read own reveal row" on public.user_reveals
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Mark own reveal seen" on public.user_reveals;
create policy "Mark own reveal seen" on public.user_reveals
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

commit;
