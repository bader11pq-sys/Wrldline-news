-- Remove the three remaining limits of the ten developments (2026-12-17):
-- 1. ten_quality_stats gains a real server-side editor/admin role check.
--    NOTE: the function is SECURITY DEFINER, so current_user is the owner
--    (postgres) inside it and private.trust_is_editor() would always pass;
--    the check therefore reads the request JWT role directly, and only
--    direct administrative SQL (session_user) bypasses it.
-- 2. The site owner's second confirmed account receives the admin role in
--    the existing trust system so the dashboard never locks him out
--    (his primary account already has role=admin).
-- 3. «وعد ومتابعة» is seeded with documented, source-linked commitments
--    from the night's edited stories only. No invented promises/deadlines:
--    conditional or year-only commitments keep due_at null.

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                        || '{"role":"admin"}'::jsonb
where email = 'badertb77@gmail.com'
  and coalesce(raw_app_meta_data->>'role', '') = '';

create or replace function public.ten_quality_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  stats jsonb;
begin
  if not (
    -- Direct administrative SQL only: no end-user JWT is present. A real
    -- authenticated request always carries auth.uid(), so it can never
    -- take this branch even though session_user is the pooler role.
    (auth.uid() is null
     and session_user in ('postgres', 'service_role', 'supabase_admin'))
    or (auth.uid() is not null
        and coalesce(auth.jwt()->'app_metadata'->>'role', '')
            in ('editor', 'admin', 'ai_editor_in_chief'))
  ) then
    raise exception 'Editor/admin required' using errcode = '42501';
  end if;

  with edited as (
    select * from public.articles
    where source_name = 'WRLDLINE NEWS' and editorial_status = 'published'
  ),
  today as (
    select * from edited
    where (published_at at time zone 'Asia/Riyadh')::date
        = (now() at time zone 'Asia/Riyadh')::date
  ),
  sections(key) as (
    values ('politics'),('rights'),('economy'),('world'),('security'),
           ('tech'),('science'),('society'),('culture'),('sports'),
           ('health'),('environment')
  )
  select jsonb_build_object(
    'generated_at', now(),
    'today_riyadh', (now() at time zone 'Asia/Riyadh')::date,
    'total_edited', (select count(*) from edited),
    'today_total', (select count(*) from today),
    'today_by_category', coalesce((
      select jsonb_object_agg(s.key, coalesce(c.n, 0))
      from sections s
      left join (select category, count(*) n from today group by category) c
        on c.category = s.key
    ), '{}'::jsonb),
    'missing_image', (select count(*) from edited where image_url is null or image_url = ''),
    'missing_source_url', (select count(*) from edited where source_url is null or source_url = ''),
    'missing_english', (select count(*) from edited e
      where not exists (
        select 1 from public.article_translations tr
        where tr.article_id = e.id and tr.lang = 'en'
          and tr.title is not null and tr.title <> ''
      )),
    'missing_why', (select count(*) from edited
      where ten_why_it_matters_ar is null or ten_why_it_matters_ar = ''),
    'gaps_today', coalesce((
      select jsonb_agg(s.key) from sections s
      where not exists (select 1 from today t where t.category = s.key)
    ), '[]'::jsonb),
    'latest_published_at', (select max(published_at) from edited)
  ) into stats;

  return stats;
end;
$$;

revoke all on function public.ten_quality_stats() from public, anon;
grant execute on function public.ten_quality_stats() to authenticated, service_role;

insert into public.ten_promises
  (who_ar, who_en, promise_ar, promise_en, promised_at, due_at, status,
   source_name, source_url, article_id)
select * from (values
  ('رئيس الوزراء العراقي علي الزيدي',
   'Iraqi Prime Minister Ali al-Zaidi',
   'حلّ قيادة عمليات الجزيرة والألوية 45 و46 و47 المرتبطة بكتائب حزب الله، والتحاق عناصرها خلال 72 ساعة بمعسكرات بلد والخالص وكربلاء وتسليم الأسلحة والعجلات والمباني إلى هيئة الحشد الشعبي.',
   'Disband the Peninsula Operations Command and the 45th, 46th and 47th brigades linked to Kataib Hezbollah, with their fighters reporting within 72 hours to camps in Balad, al-Khalis and Karbala and surrendering weapons, vehicles and buildings to the PMF commission.',
   date '2026-12-15', date '2026-12-18', 'pending',
   'Al Jazeera',
   'https://www.aljazeera.com/amp/news/2026/12/16/iraqi-pm-al-zaidi-orders-three-kataib-hezbollah-linked-brigades-to-disband',
   'e377154c-8a5f-4263-8d20-e46a203e80dd'::uuid),
  ('وزارة الأمن الداخلي الأمريكية (الوزير ماركواين مولين)',
   'US Department of Homeland Security (Secretary Markwayne Mullin)',
   'إنهاء وضع الحماية المؤقتة (TPS) للسودانيين في الولايات المتحدة بعد فترة انتقالية من 60 يوماً، على أن ينتهي الوضع وتصاريح العمل الممددة تلقائياً في 15 فبراير 2027.',
   'Terminate Temporary Protected Status (TPS) for Sudanese nationals in the United States after a 60-day transition, with the designation and automatically extended work permits ending on 15 February 2027.',
   date '2026-12-16', date '2027-02-15', 'pending',
   'US Department of Homeland Security',
   'https://www.dhs.gov/news/2026/12/16/dhs-terminates-temporary-protected-status-sudan',
   'd7598478-7b6e-42af-bd35-587dfafe24d1'::uuid),
  ('المملكة العربية السعودية',
   'Kingdom of Saudi Arabia',
   'تولّي رئاسة مجموعة العشرين واستضافة قمة قادتها في عام 2030.',
   'Assume the G20 Presidency and host its Leaders'' Summit in 2030.',
   date '2026-12-16', null::date, 'pending',
   'Saudi Press Agency (SPA)',
   'https://www.spa.gov.sa/en/N2755625',
   '65e92193-b5a7-428e-ae9e-c9d4624d33e1'::uuid),
  ('الرئيس الأوكراني فولوديمير زيلينسكي',
   'Ukrainian President Volodymyr Zelenskyy',
   'التنحي وعدم الترشح مجدداً إذا أوقف بوتين الحرب وحصلت أوكرانيا على ضمانات أمنية (عرض مشروط بلا موعد معلن).',
   'Step down and not run again if Putin stops the war and Ukraine receives security guarantees (a conditional offer with no announced deadline).',
   date '2026-12-15', null::date, 'pending',
   'Al Jazeera / Reuters',
   'https://www.aljazeera.com/news/2026/12/16/zelenskyy-offers-to-step-down-what-will-it-take-to-end-russia-ukraine-war',
   '5f9b734e-d6dd-4f6d-b385-24acdd305a91'::uuid)
) as seed(who_ar, who_en, promise_ar, promise_en, promised_at, due_at,
          status, source_name, source_url, article_id)
where not exists (
  select 1 from public.ten_promises p
  where p.source_url = seed.source_url and p.who_ar = seed.who_ar
);

notify pgrst, 'reload schema';
