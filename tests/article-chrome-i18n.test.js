// The article shell is rendered by the Worker in the story's own language, and the
// browser then rewrites chrome for a reader who chose English. That rewrite only
// reaches strings it can find: every chrome node the shell emits has to name both
// languages itself, or it stays Arabic under an English body.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadWorkerModule } = require('./helpers/load-worker.mjs');

const ROOT = path.resolve(__dirname, '..');
const NOW = new Date('2026-11-15T04:00:00.000Z');
const ORIGIN = 'https://al-ghaib.us.ci';
const ENV = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_fixture' };
const ID = '00000000-0000-4000-8000-000000000001';
const ARTICLE = {
  id: ID, title: 'خبر منشور للتحقق', summary: 'ملخص منشور قصير مع تفاصيل مسندة إلى المصدر.',
  author: null, lang: 'ar', category: 'world', country: 'العالم', source_name: 'Fixture News',
  source_url: 'https://source.example/story/1', published_at: new Date(NOW.getTime() - 60000).toISOString(),
  is_breaking: false, verification: 'unconfirmed', editorial_status: 'published',
  image_url: 'https://source.example/photo.jpg', image_credit: 'رويترز'
};

async function renderArticle(record = ARTICLE) {
  const fetchImpl = async (url, options) => {
    const name = new URL(url).pathname.split('/').at(-1);
    const args = JSON.parse(options.body || '{}');
    const rows = name === 'public_news_article' ? [record].filter(a => a.id === args.p_id) : [];
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const worker = (await loadWorkerModule(path.join(ROOT, 'cloudflare/workers/wrldline-public'))).createWorker({ fetchImpl, now: () => NOW });
  const response = await worker.fetch(new Request(ORIGIN + '/news/' + record.id), ENV);
  return { status: response.status, html: await response.text() };
}

test('article chrome names both languages so the browser rewrite can reach it', async () => {
  const { status, html } = await renderArticle();
  assert.equal(status, 200);
  // Navigation: the Worker emits the archive entry and every registry section.
  assert.match(html, /data-i18n-ar="الأرشيف" data-i18n-en="Archive"/);
  assert.match(html, /data-i18n-ar="غرفة الحرب الحية" data-i18n-en="Live War Room"/);
  assert.match(html, /data-i18n-ar="وردلاين شورتس" data-i18n-en="WRLDLINE Shorts"/);
  // The badge above the headline is chrome, not article text.
  assert.match(html, /data-i18n-ar="ملخص منسوب" data-i18n-en="Attributed summary"/);
  const original = await renderArticle({ ...ARTICLE, content_type: 'original', source_name: 'WRLDLINE NEWS' });
  assert.match(original.html, /data-i18n-ar="من تحرير WRLDLINE" data-i18n-en="From the WRLDLINE desk"/);
  // The breadcrumb section name is looked up in the taxonomy at runtime, so it is
  // marked rather than annotated with a fixed pair.
  assert.match(html, /<span data-breadcrumb-section>/);
  // The image credit label belongs to the interface; the credit text does not.
  assert.match(html, /<span data-i18n-ar="الصورة: " data-i18n-en="Image: ">الصورة: <\/span>رويترز/);
});

test('the browser rewrite reads chrome labels from the page instead of a second table', () => {
  const source = fs.readFileSync(path.join(ROOT, 'public-news.js'), 'utf8');
  assert.match(source, /\[data-i18n-ar\]\[data-i18n-en\]/);
  assert.match(source, /dataset\[lang === "en" \? "i18nEn" : "i18nAr"\]/);
  assert.match(source, /querySelector\("\[data-breadcrumb-section\]"\)/);
  // The old guard only fired when the breadcrumb ended in a bare text node, which
  // it never does once the section link or the English-edition link is present.
  assert.doesNotMatch(source, /lastChild\?\.nodeType === Node\.TEXT_NODE\) trail\.lastChild\.textContent/);
});
