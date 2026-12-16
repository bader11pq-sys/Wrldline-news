-- WRLDLINE NEWS — ten developments, feature 2: «ليش يهمني؟ ووش بعد؟»
-- Additive and idempotent: four new nullable text columns on public.articles.
-- No existing column is altered, no data is backfilled or invented.
-- Empty/NULL means "not written yet" and the article page hides the box.
-- Editorial guidance: docs/ten-article-editorial.md

alter table public.articles
  add column if not exists ten_why_it_matters_ar text,
  add column if not exists ten_why_it_matters_en text,
  add column if not exists ten_what_next_ar text,
  add column if not exists ten_what_next_en text;

comment on column public.articles.ten_why_it_matters_ar is
  'Editorial: why this story matters to the reader (Arabic). NULL = not written; UI hides the box.';
comment on column public.articles.ten_why_it_matters_en is
  'Editorial: why this story matters to the reader (English). NULL = not written; UI hides the box.';
comment on column public.articles.ten_what_next_ar is
  'Editorial: what to watch next, grounded in the story (Arabic). NULL = not written; UI hides the box.';
comment on column public.articles.ten_what_next_en is
  'Editorial: what to watch next, grounded in the story (English). NULL = not written; UI hides the box.';
