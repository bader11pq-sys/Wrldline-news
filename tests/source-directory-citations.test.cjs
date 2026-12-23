// The public sources page must list the outlets a reader can check, which are
// the documented citations each story records, not the desk label stored in
// articles.source_name. These tests hold the three parts of that in place: the
// additive database function, the page preferring it with a fallback, and the
// narrow spelling merge that must not fuse two different outlets.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const MIGRATION = 'supabase/migrations/20261222120000_public_source_citations.sql';

test('the citations function exists and reads the documented sources array', () => {
  assert.ok(fs.existsSync(path.join(ROOT, MIGRATION)), 'the additive migration must exist');
  const sql = read(MIGRATION);
  assert.match(sql, /create or replace function public\.public_source_citations/i);
  assert.match(sql, /jsonb_array_elements\(coalesce\(a\.sources/i, 'it must read articles.sources, not source_name');
  assert.match(sql, /group by x\.citation_name/i, 'it must group by the citation name');
  assert.match(sql, /grant execute on function public\.public_source_citations\(integer, integer\) to anon/i);
});

test('the citations function keeps the published-only scope and excludes mirrors', () => {
  const sql = read(MIGRATION);
  assert.match(sql, /a\.editorial_status = 'published'/i);
  assert.match(sql, /a\.audience_lane in \('arabic', 'world'\)/i);
  assert.match(sql, /strpos\(x\.haystack, 't\.me'\) = 0/i);
  assert.match(sql, /interval '1 hour'/i, 'the window must stay bounded');
});

test('the page prefers citations and falls back to the older directory', () => {
  const js = read('intelligence-sources.js');
  const citations = js.indexOf('public_source_citations');
  const legacy = js.indexOf('public_source_directory');
  assert.ok(citations > 0 && legacy > 0, 'both endpoints must be named');
  assert.ok(citations < legacy, 'the citations endpoint must be tried first');
  assert.match(js, /for \(const path of \[CITATIONS_RPC, LEGACY_RPC\]\)/);
});

test('the merge never adds a corroborating citation up as a second source', () => {
  const js = read('intelligence-sources.js');
  assert.doesNotMatch(js, /current\.count \+= row\.count/, 'counts must not be summed across variants');
  assert.match(js, /current\.count = Math\.max\(current\.count, row\.count\)/, 'the largest single count is the honest number');
  assert.match(js, /hostKey\(row\.url\) \|\| aliasKey\(row\.name\)/, 'rows are grouped by the host they link to');
  assert.match(js, /headlineSuffix/, 'a headline appended after a dash is not a second publisher');
});

test('the spelling merge only folds a form that is actually present', () => {
  const js = read('intelligence-sources.js');
  assert.match(js, /function mergeAliases/);
  assert.match(js, /present\.has\(group\.bare\)/, 'the bare form must exist in the sample before merging into it');
  assert.match(js, /replace\(\/\^ال\//, 'only the Arabic definite article is folded');
});

test('the page states its window and that a citation is not an endorsement', () => {
  const html = read('sources.html');
  assert.match(html, /آخر 72 ساعة/);
  assert.match(html, /ولا يعني تأييدها/);
  assert.match(html, /ولا يعد تحققاً بشرياً/);
});

test('the page loads the script version that carries the citations change', () => {
  const html = read('sources.html');
  assert.match(html, /intelligence-sources\.js\?v=20261222-citations1/);
  assert.match(read('index.html'), /script\.js\?v=20261222-batch1/);
});
