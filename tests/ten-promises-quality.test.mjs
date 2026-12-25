// Features 6 (وعد ومتابعة) and 10 (editorial quality dashboard).
// Pure-logic + file-contract tests; no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(ROOT, rel), 'utf8');

const promises = require('../promises.js');
const quality = require('../quality.js');

test('migration: ten_promises shape, mandatory source, status check, idempotent', async () => {
  const sql = await read('supabase/migrations/20261217030000_ten_promises.sql');
  assert.match(sql, /create table if not exists public\.ten_promises/);
  for (const column of [
    'id uuid primary key', 'who_ar', 'who_en', 'promise_ar', 'promise_en',
    'promised_at date not null', 'due_at date', 'source_name',
    'verdict_ar', 'verdict_en', 'article_id uuid references public\.articles',
    'created_at timestamptz', 'updated_at timestamptz'
  ]) assert.match(sql, new RegExp(column), column);
  assert.match(sql, /source_url text not null/);
  assert.match(sql, /status in \('pending', 'fulfilled', 'broken', 'postponed'\)/);
  assert.match(sql, /due_at is null or due_at >= promised_at/);
  assert.match(sql, /create index if not exists/);
  assert.match(sql, /drop policy if exists/);
  // No seed rows: promises are never invented by the migration.
  assert.doesNotMatch(sql, /insert into public\.ten_promises/i);
});

test('migration: RLS public read only, no anon/authenticated write path', async () => {
  const sql = await read('supabase/migrations/20261217030000_ten_promises.sql');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.ten_promises from anon, authenticated/);
  assert.match(sql, /grant select on public\.ten_promises to anon, authenticated/);
  assert.match(sql, /create policy "Public can read tracked promises"[\s\S]*?for select[\s\S]*?to anon, authenticated/);
  assert.doesNotMatch(sql, /for (insert|update|delete)/i);
  assert.doesNotMatch(sql, /grant (insert|update|delete|all) on public\.ten_promises/i);
});

test('promises page: tracker wired to REST table, honest empty state, no placeholders in UI', async () => {
  const html = await read('promises.html');
  const js = await read('promises.js');
  assert.match(html, /href="promises\.css"/);
  assert.match(html, /src="promises\.js"/);
  assert.match(html, /id="tenPromises"/);
  assert.match(js, /rest\/v1\/ten_promises/);
  assert.match(js, /غير مفعّل بعد|not activated yet/);
  assert.match(js, /لا وعود موثقة منشورة بعد/);
  // Structural placeholders belong in the editorial doc only, never the UI.
  assert.doesNotMatch(html + js, /\[اسم|\[Name of official/);
  const doc = await read('docs/ten-promises-editorial.md');
  assert.match(doc, /\[اسم المسؤول أو الجهة\]/);
  for (const status of ['pending', 'fulfilled', 'broken', 'postponed']) {
    assert.ok(doc.includes(status), `doc covers ${status}`);
  }
});

test('promises logic: filtering and counts by status', () => {
  const rows = [
    { status: 'pending' }, { status: 'fulfilled' },
    { status: 'pending' }, { status: 'broken' }, null
  ];
  assert.equal(promises.filterPromises(rows, 'all').length, 5);
  assert.equal(promises.filterPromises(rows, 'pending').length, 2);
  assert.equal(promises.filterPromises(rows, 'postponed').length, 0);
  assert.deepEqual(promises.countByStatus(rows),
    { all: 4, pending: 2, fulfilled: 1, broken: 1, postponed: 0 });
  assert.equal(promises.safeUrl('javascript:alert(1)'), '');
  assert.equal(promises.safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.deepEqual(promises.STATUSES, ['pending', 'fulfilled', 'broken', 'postponed']);
});

test('quality page: noindex, unlisted, existing sign-in gate, honest limits', async () => {
  const html = await read('quality.html');
  assert.match(html, /<meta name="robots" content="noindex,nofollow">/);
  assert.match(html, /src="auth-guard\.js(?:\?v=[a-z0-9-]+)?"/);
  assert.match(html, /src="quality\.js"/);
  assert.match(html, /أعداد مجمعة من أخبار منشورة/);
  assert.match(html, /تتحقق خادمياً من دور الحساب/);
  // The root quality.css is the site-wide quality layer; the dashboard must
  // not repurpose it as its page stylesheet.
  assert.doesNotMatch(html, /href="quality\.css"/);
});

test('quality data: RPC contract only, never direct articles reads', async () => {
  const js = await read('quality.js');
  assert.match(js, /POST \/rest\/v1\/rpc\/ten_quality_stats|rpc\/ten_quality_stats/);
  assert.match(js, /method: "POST"/);
  assert.match(js, /body: "\{\}"/);
  assert.match(js, /response\.status === 404/);
  // Server-side role gate: session token is sent, refusal is shown honestly.
  assert.match(js, /Authorization.*Bearer/);
  assert.match(js, /response\.status === 401 \|\| response\.status === 403/);
  assert.match(js, /للمحررين فقط/);
  assert.match(js, /غير مفعّلة بعد/);
  // Edited-published-only scope is documented as the RPC's contract.
  assert.match(js, /source_name='WRLDLINE NEWS'/);
  assert.match(js, /editorial_status='published'/);
  // No direct table reads that would bypass the aggregate contract.
  assert.doesNotMatch(js, /rest\/v1\/articles/);
  assert.doesNotMatch(js, /rest\/v1\/article_translations/);
});

test('quality logic: Riyadh day boundary', () => {
  // 2026-12-16T21:30Z is already 2026-12-17 00:30 in Asia/Riyadh (UTC+3).
  assert.equal(quality.riyadhDateKey(new Date('2026-12-16T21:30:00Z')), '2026-12-17');
  assert.equal(quality.riyadhDateKey(new Date('2026-12-16T20:59:59Z')), '2026-12-16');
  assert.equal(quality.riyadhDateKey(new Date('2026-12-16T21:00:00Z')), '2026-12-17');
});

test('quality logic: fixture stats, category rows and gaps', () => {
  const stats = quality.normalizeStats({
    generated_at: '2026-12-17T00:05:00Z',
    today_riyadh: '2026-12-17',
    total_edited: 42,
    today_total: 5,
    today_by_category: { politics: 3, economy: 2, rights: 0 },
    missing_image: 1,
    missing_source_url: 0,
    missing_english: 2,
    missing_why: null,
    gaps_today: ['rights', 'world'],
    latest_published_at: '2026-12-16T23:40:00Z'
  });
  assert.equal(stats.todayTotal, 5);
  assert.equal(stats.totalEdited, 42);
  // null missing_why stays null ("not enabled yet"), never an invented 0.
  assert.equal(stats.missingWhy, null);

  const rows = quality.categoryRows(stats);
  assert.equal(rows.find((r) => r.key === 'politics').count, 3);
  assert.equal(rows.find((r) => r.key === 'rights').count, 0);
  // Every site section is present even when the RPC omits zero categories.
  assert.equal(rows.length, quality.SECTIONS.length);
  for (const key of ['politics', 'rights', 'economy']) {
    assert.ok(rows.some((r) => r.key === key), key);
  }

  assert.deepEqual(quality.gapSections(stats).map((r) => r.key), ['rights', 'world']);
});

test('quality logic: gaps derived when RPC omits gaps_today; bad shapes rejected', () => {
  const stats = quality.normalizeStats({
    today_by_category: { politics: 1, rights: 1, economy: 1 }
  });
  const gaps = quality.gapSections(stats).map((r) => r.key);
  assert.ok(!gaps.includes('politics'));
  assert.ok(gaps.includes('environment'));
  assert.equal(quality.normalizeStats(null), null);
  assert.equal(quality.normalizeStats('nope'), null);
  // Array-wrapped single object is tolerated.
  assert.equal(quality.normalizeStats([{ today_total: 3 }]).todayTotal, 3);
});
