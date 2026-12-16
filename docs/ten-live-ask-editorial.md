# حدث حي + اسأل وردلاين — آلية التحرير (الميزتان 1 و9)

صفحتان: `live-event.html` و`ask.html` (عربي افتراضياً، `?lang=en` للإنجليزية).
البيانات في ثلاث جداول أضافها
`supabase/migrations/20261217010000_ten_live_events_reader_questions.sql`
(إضافي وidempotent، بلا أي بذرة بيانات). الكتابة التحريرية كلها بـ
service_role فقط (SQL editor في Supabase أو سكربت محرر موثوق)؛ المتصفح
لا يكتب إلا سؤال قارئ جديداً، ولا يقرأ إلا الأحداث الحية والإجابات المنشورة.

قاعدة ثابتة للميزتين: **لا أرشيف RSS في أي واجهة.** التطورات تُبنى على
أخبارنا المحررة فقط (`source_name = 'WRLDLINE NEWS'` و
`editorial_status = 'published'`) أو على مصدر موثق يذكره المحرر صراحة في
حقل المصدر. والـmigration يفرض ذلك في القاعدة: أي `article_id` في تحديث
حي يجب أن يشير إلى خبر محرر منشور، وإلا رفضه trigger.

## 1) حدث حي — متى نفتح حدثاً؟

نفتح صفحة حدث حي فقط حين يكون الحدث متطوراً فعلاً ونتوقع تحديثات موثقة
متتابعة (قرار/محاكمة/قمة/كارثة قيد التطور)، لا لكل خبر. صفحة واحدة لكل
حدث، و`slug` إنجليزي قصير ثابت لا يتغير بعد النشر.

### إنشاء حدث (service_role)

```sql
insert into public.ten_live_events
  (slug, title_ar, title_en, summary_ar, summary_en, status, category, country, image_url)
values
  ('tunisia-ghannouchi-case',
   '<العنوان العربي كما نُشر في خبرنا المحرر>',
   '<English title, or null>',
   '<سطر أو سطران: وش الحدث وليش نتابع>',
   null, 'active', 'rights', 'تونس', null)
returning id, slug;
```

### إضافة تطور

كل تطور صف واحد، الأحدث يظهر في الأعلى تلقائياً (`published_at` تنازلي).
اكتب دائماً `what_changed_ar`: جملة واحدة تجيب «وش تغيّر من آخر تحديث؟» —
هذا سطر الصفحة الأول، وليس تكراراً للعنوان. واذكر المصدر (`source_name` +
`source_url`)، واربط `article_id` بخبرنا المحرر المنشور إن وجد.

```sql
insert into public.ten_live_event_updates
  (event_id, headline_ar, headline_en, body_ar, body_en,
   what_changed_ar, what_changed_en, source_name, source_url, article_id)
select e.id,
  '<عنوان التطور كما ورد في خبرنا المحرر المنشور>',
  null, null, null,
  '<جملة واحدة: وش تغيّر فعلياً منذ التحديث السابق>',
  null,
  'WRLDLINE NEWS', '<رابط مصدر الخبر كما هو في قاعدتنا>', '<article uuid>'
from public.ten_live_events e
where e.slug = 'tunisia-ghannouchi-case';
```

قواعد التطورات:

- لا تطور بلا مصدر مذكور، ولا إعادة نشر لعنوان قديم كأنه جديد.
- `published_at` مستقبلي = تطور مجدول لا يظهر للقراء قبل وقته (RLS).
- تصحيح تطور منشور: عدّل الصف نفسه واذكر التصحيح في `body_ar`؛ لا تحذف
  بصمت. الحذف للحالات القانونية/الأمنية فقط.
- عند انتهاء الحدث: `update public.ten_live_events set status='closed' ...`
  تبقى الصفحة قابلة للقراءة كأرشيف للمتابعة، وتختفي من قائمة النشط.
- الصورة `image_url` يجب أن تكون https وبحقوق واضحة وائتمان في المصدر،
  كقاعدة صور الأخبار نفسها.

القراءة العامة: `anon`/`authenticated` لهما `select` فقط على الجدولين،
وسياسة RLS تعرض الأحداث `active`/`closed` والتطورات المنشورة وقتها فقط.
لا توجد أي سياسة كتابة عامة.

## 9) اسأل وردلاين — دورة السؤال

1. القارئ يرسل من `ask.html` → صف `status='new'` في `ten_reader_questions`.
   **لا يُنشر شيء تلقائياً**؛ الصفحة تقول ذلك صراحة بعد الإرسال.
2. المحررون يراجعون أسبوعياً (service_role): يختارون أسئلة الشرح
   الأسبوعي، يبحثون في مصادر موثقة، ويكتبون الإجابة.
3. الإجابة تُنشر بتحديث الصف نفسه؛ عندها فقط يظهر السؤال والإجابة في
   `ask.html` عبر view اسمه `ten_reader_questions_public`.
4. أسئلة التصحيح الموثقة عن خبر منشور تُعالج أسرع من الدورة الأسبوعية،
   عبر مسار التصحيحات المعتاد، لا بانتظار الشرح.

### مراجعة الأسئلة الجديدة (service_role فقط)

```sql
select id, created_at, lang, topic, question, contact_email
from public.ten_reader_questions
where status = 'new'
order by created_at asc;
```

### نشر إجابة / رفض سؤال

```sql
-- نشر إجابة (يظهر فوراً في ask.html عبر الـview، بدون البريد)
update public.ten_reader_questions
set status = 'answered',
    answer_ar = '<شرح موثق: وش صار، ليش يهم، وش بعد — مع ذكر المصادر>',
    answer_en = '<English answer, or null>',
    answered_at = now()
where id = '<question uuid>' and status = 'new';

-- رفض (مسيء/دعائي/خارج التغطية) — لا يظهر أبداً
update public.ten_reader_questions
set status = 'rejected'
where id = '<question uuid>' and status = 'new';
```

قيود القاعدة تفرض الاتساق: `answered` يتطلب إجابة و`answered_at`، وغير
المجاب لا يحمل أي إجابة.

### الخصوصية والأمان

- `contact_email` اختياري، لغرض التنبيه فقط. **لا توجد سياسة select على
  الجدول الأساسي و`select` مسحوب من anon**، فلا يمكن قراءة البريد (ولا
  الأسئلة غير المجابة) عبر REST بالمفتاح العام.
- القراءة العامة فقط عبر `ten_reader_questions_public`: يعرض
  `id/question/topic/lang/answer_ar/answer_en/answered_at` للصفوف
  `answered` فقط — بلا بريد وبلا حالة وبلا تاريخ إرسال. الـview مقصود
  أن لا يكون `security_invoker` (وإلا احتاج anon قراءة الجدول) وله
  `security_barrier = true`.
- إدخال anon مقيد بسياسة RLS (`status='new'` وإجابات فارغة وطول
  10–500) وبمنح إدخال على أعمدة محددة فقط (لا `id` ولا `created_at`)،
  وأي إجابة غير فارغة تُرفض بالسياسة وبقيد الاتساق، فلا يستطيع الزائر
  نشر سؤاله بنفسه.
- حماية السبام في النموذج (honeypot مخفي لا يُرسل ولا يُحفظ، حد أدنى
  لزمن التعبئة 3 ثوانٍ، حد روابط، cooldown محلي دقيقة) هي احتكاك ضد
  البوتات الساذجة، ليست حداً أمنياً؛ الحد الأمني هو RLS أعلاه، وقيد
  قاعدة يرفض الأسئلة ذات 3 روابط فأكثر. إن ظهر سبام حقيقي، الخطوة
  التالية endpoint خادمي بحد معدل (نمط `contact-submit`)، لا تشديد
  النموذج وحده.
- احذف `contact_email` من الأسئلة المرفوضة/القديمة دورياً؛ لا حاجة
  للاحتفاظ به بعد إغلاق الدورة.
