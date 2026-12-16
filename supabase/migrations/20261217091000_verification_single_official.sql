alter table public.articles drop constraint articles_verification_check;
alter table public.articles add constraint articles_verification_check
  check (verification = any (array['confirmed','official_confirmed','multi','single','preliminary','unconfirmed','disputed']));
