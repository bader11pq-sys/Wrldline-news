-- Rollback for 20261226170000_article_feedback.sql
-- Drops the editor report first, then the vote table and its indexes.
drop function if exists public.article_feedback_report(integer);
drop table if exists public.article_feedback;
