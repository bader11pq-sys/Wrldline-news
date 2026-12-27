// The reader-feedback control is server-rendered so it exists without JavaScript,
// is labelled in both editions from the element itself, and never carries a tally:
// the counts stay inside the newsroom.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadWorkerModule } = require('./helpers/load-worker.mjs');

const ROOT = path.resolve(__dirname, '..');
const NOW = new Date('2026-11-15T04:00:00.000Z');
const ORIGIN = 'https://al-ghaib.us.ci';
const ENV = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_fixture' };
const ID = '00000000-0000-4000-8000-000000000002';
const ARTICLE = {
  id: ID, title: 'خبر منشور للتحقق', summary: 'ملخص منشور قصير مع تفاصيل مسندة إلى المصدر.',
  author: null, lang: 'ar', category: 'world', country: 'العالم', source_name: 'Fixture News',
  source_url: 'https://source.example/story/2', published_at: new Date(NOW.getTime() - 60000).toISOString(),
  is_breaking: false, verification: 'unconfirmed', editorial_status: 'published'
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

test('the article page carries a bilingual feedback control for this article', async () => {
  const { status, html } = await renderArticle();
  assert.equal(status, 200);
  assert.match(html, /<section class="pn-feedback" data-article-feedback data-feedback-article="00000000-0000-4000-8000-000000000002">/);
  assert.match(html, /data-feedback-vote="useful"/);
  assert.match(html, /data-feedback-vote="not_useful"/);
  // Both editions read their label from the element, like the rest of the chrome.
  assert.match(html, /data-i18n-ar="هل أفادك هذا الخبر؟" data-i18n-en="Did this article help you\?"/);
  assert.match(html, /data-i18n-ar="أفادني" data-i18n-en="Yes"/);
  assert.match(html, /data-i18n-ar="لم يفدني" data-i18n-en="Not really"/);
  assert.match(html, /data-i18n-ar="شكراً، سُجّل رأيك\." data-i18n-en="Thanks, your answer is recorded\."/);
  // The buttons start unpressed and the thank-you line starts hidden.
  assert.match(html, /data-feedback-vote="useful" aria-pressed="false"/);
  assert.match(html, /data-feedback-thanks role="status" aria-live="polite" hidden/);
});

test('no tally reaches the reader and the block sits after the actions row', async () => {
  const { html } = await renderArticle();
  assert.doesNotMatch(html, /useful_count|not_useful_count|data-feedback-count/);
  const actions = html.indexOf('class="public-news-actions"');
  const feedback = html.indexOf('data-article-feedback');
  const related = html.indexOf('class="pn-related"');
  assert.ok(actions > 0 && feedback > actions, 'feedback follows the share row');
  if (related > 0) assert.ok(feedback < related, 'feedback precedes the related block');
});

test('the feedback block is rendered once, on the article, not on the index', async () => {
  const { html } = await renderArticle();
  assert.equal(html.match(/data-article-feedback/g).length, 1);
});
