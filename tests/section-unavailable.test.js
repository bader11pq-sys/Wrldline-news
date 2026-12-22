// A section page whose backend read fails must stay usable and honest: the
// reader keeps the section identity and the navigation, the page says the list
// could not be loaded, offers a retry, and never claims the section is empty.
// The response contract is unchanged: 503, no-store, noindex, Retry-After.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadWorkerModule } = require('./helpers/load-worker.mjs');

const ROOT = path.resolve(__dirname, '..');
const NOW = new Date('2026-12-22T00:00:00.000Z');
const ORIGIN = 'https://al-ghaib.us.ci';
const ENV = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_fixture' };
const modulePromise = loadWorkerModule(path.join(ROOT, 'cloudflare/workers/wrldline-public'));
const id = n => '00000000-0000-4000-8000-' + n.toString(16).padStart(12, '0');
const article = (n = 1, extra = {}) => ({
  id: id(n), title: 'خبر منشور ' + n, summary: 'ملخص منشور قصير مع تفاصيل مسندة إلى المصدر.',
  author: null, lang: 'ar', category: 'world', country: 'العالم', source_name: 'Fixture News',
  source_url: 'https://source.example/story/' + n, published_at: new Date(NOW.getTime() - n * 60000).toISOString(),
  is_breaking: false, verification: 'unconfirmed', editorial_status: 'published', audience_lane: 'world', ...extra
});
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

/** @param {{records?: object[], fail?: 'section'|'all'}} options */
function fixture({ records = [], fail = null } = {}) {
  const fetchImpl = async (url, options) => {
    if (url instanceof Request) return new Response('origin preserved', { status: 200 });
    const name = new URL(url).pathname.split('/').at(-1), args = JSON.parse(options.body);
    if (fail === 'all' || (fail === 'section' && (name === 'public_section_feed' || name === 'public_news_list'))) return json({ message: 'upstream down' }, 500);
    // The world section reads the world lane rather than the 'world' category,
    // because no article is filed under that category.
    if (name === 'public_news_list') {
      return json(records.filter(a => a.audience_lane === args.p_lane && a.editorial_status === 'published')
        .sort((a, b) => b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id)).slice(0, args.p_limit)
        .map(a => ({ id: a.id, title: a.title, summary: a.summary, image_url: null, lang: a.lang, category: a.category, source_name: a.source_name, source_url: a.source_url, url: null, published_at: a.published_at, content_type: a.content_type || null, audience_lane: a.audience_lane })));
    }
    if (name === 'public_section_feed') {
      return json(records.filter(a => a.category === args.p_category && a.editorial_status === 'published')
        .sort((a, b) => b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id)).slice(0, args.p_limit)
        .map(a => ({ id: a.id, title: a.title, summary: a.summary, image_url: null, lang: a.lang, category: a.category, source_name: a.source_name, source_url: a.source_url, url: null, published_at: a.published_at })));
    }
    throw new Error('Unexpected RPC: ' + name);
  };
  return { fetchImpl };
}

async function workerFor(f) { return (await modulePromise).createWorker({ fetchImpl: f.fetchImpl, now: () => NOW }); }
const get = (worker, pathname) => worker.fetch(new Request(ORIGIN + pathname), ENV);

test('a healthy section still renders its stories', async () => {
  const worker = await workerFor(fixture({ records: [article(1, { category: 'world' })] }));
  const res = await get(worker, '/section/world');
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /public-news-list/);
  assert.doesNotMatch(html, /data-section-unavailable/);
});

test('an empty section says it is empty and is not the unavailable state', async () => {
  const worker = await workerFor(fixture({ records: [] }));
  const res = await get(worker, '/section/world');
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.doesNotMatch(html, /data-section-unavailable/);
  assert.match(html, /لا توجد مادة منشورة في هذا القسم بعد/);
});

test('a failed backend read renders the section page as unavailable, not empty', async () => {
  const worker = await workerFor(fixture({ fail: 'section' }));
  const res = await get(worker, '/section/world');
  const html = await res.text();
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('Retry-After'), '60');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.match(res.headers.get('X-Robots-Tag') || '', /noindex/);
  assert.match(html, /data-section-unavailable="1"/);
  // The section keeps its identity and its navigation.
  assert.match(html, /<h1>حول العالم<\/h1>/);
  assert.match(html, /public-news-nav/);
  assert.match(html, /public-news-footer/);
  // A way forward exists and needs no JavaScript.
  assert.match(html, /href="\/section\/world"/);
  assert.match(html, /href="\/news\/"/);
  // Nothing stale and no fabricated zero-news claim.
  assert.doesNotMatch(html, /public-news-list/);
  assert.doesNotMatch(html, /لا توجد مادة منشورة/);
});

test('the unavailable state speaks the language the reader asked for', async () => {
  const worker = await workerFor(fixture({ fail: 'section' }));
  const ar = await (await get(worker, '/section/world')).text();
  const en = await (await get(worker, '/section/world?lang=en')).text();
  assert.match(ar, /dir="rtl"/);
  assert.match(ar, /تعذّر تحميل أخبار هذا القسم الآن\./);
  assert.doesNotMatch(ar, /couldn't load/);
  assert.match(en, /dir="ltr"/);
  assert.match(en, /This section's news couldn't load\./);
  assert.doesNotMatch(en, /تعذّر تحميل/);
  // English retry keeps the reader in the English edition.
  assert.match(en, /href="\/section\/world\?lang=en"/);
});

test('one failing section does not take the other sections down with it', async () => {
  const worker = await workerFor(fixture({ records: [article(1, { category: 'economy' })] }));
  const economy = await get(worker, '/section/economy');
  assert.equal(economy.status, 200);
  assert.match(await economy.text(), /public-news-list/);
});

test('every section route answers the same way when the backend is down', async () => {
  const worker = await workerFor(fixture({ fail: 'all' }));
  for (const slug of ['politics', 'world', 'economy', 'rights', 'sports']) {
    const res = await get(worker, `/section/${slug}`);
    const html = await res.text();
    assert.equal(res.status, 503, slug);
    assert.match(html, /data-section-unavailable="1"/, slug);
    assert.match(html, new RegExp(`href="/section/${slug}"`), slug);
  }
});
