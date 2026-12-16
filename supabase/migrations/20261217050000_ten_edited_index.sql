-- Ten developments: additive index so edited-only feeds/stats do not time
-- out scanning the full articles archive. Idempotent.
create index if not exists ten_articles_edited_idx
  on public.articles (source_name, editorial_status, published_at desc);
create index if not exists ten_articles_edited_category_idx
  on public.articles (source_name, editorial_status, category, published_at desc);
