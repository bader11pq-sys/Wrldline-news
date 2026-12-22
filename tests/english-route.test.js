/* The clean English permalink.
 *
 * /en/<uuid> is the address a reader can keep. The page itself stays on Pages,
 * so the Worker rewrites only that exact shape to /en/story?id=<uuid>. Every
 * other /en/ path must reach the origin untouched: the route exists for the
 * permalink, not to take over the English edition.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadWorkerModule } = require('./helpers/load-worker.mjs');

const ROOT = path.resolve(__dirname, '..');
const modulePromise = loadWorkerModule(path.join(ROOT, 'cloudflare/workers/wrldline-public'));
const ENV = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_fixture' };
const ORIGIN = 'https://al-ghaib.us.ci';
const ID = 'cdd0b150-f408-4b82-b165-96ca9d4b783a';

async function run(request) {
  const seen = [];
  const worker = (await modulePromise).createWorker({
    fetchImpl: async (input) => {
      seen.push(input instanceof Request ? input.url : String(input));
      return new Response('origin page', { status: 200, headers: { 'content-type': 'text/html' } });
    }
  });
  const response = await worker.fetch(request, ENV);
  return { seen, response };
}

test('the uuid form is rewritten to the by-id page and keeps the origin response', async () => {
  const { seen, response } = await run(new Request(`${ORIGIN}/en/${ID}`));
  assert.equal(response.status, 200);
  assert.deepEqual(seen, [`${ORIGIN}/global.html?article=${ID}`]);
});

test('a trailing slash on the uuid form is rewritten the same way', async () => {
  const { seen } = await run(new Request(`${ORIGIN}/en/${ID}/`));
  assert.deepEqual(seen, [`${ORIGIN}/global.html?article=${ID}`]);
});

test('the page itself, and every other /en/ path, is proxied untouched', async () => {
  for (const pathname of ['/en/story', `/global.html?article=${ID}`, '/en/', '/en/story.html', '/en/not-a-uuid', '/en/global']) {
    const { seen } = await run(new Request(`${ORIGIN}${pathname}`));
    assert.deepEqual(seen, [`${ORIGIN}${pathname}`], `${pathname} must reach the origin unchanged`);
  }
});

test('a write method on the permalink is refused rather than proxied', async () => {
  const { seen, response } = await run(new Request(`${ORIGIN}/en/${ID}`, { method: 'POST' }));
  assert.equal(response.status, 405);
  assert.deepEqual(seen, []);
});
