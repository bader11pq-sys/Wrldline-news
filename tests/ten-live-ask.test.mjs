import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const FILES = [
  'live-event.html', 'live-event.js', 'live-event.css',
  'ask.html', 'ask.js', 'ask.css',
  'supabase/migrations/20261217010000_ten_live_events_reader_questions.sql',
  'docs/ten-live-ask-editorial.md'
];
const sql = read(FILES[6]);
const liveJs = read('live-event.js');
const askJs = read('ask.js');
const askHtml = read('ask.html');
const liveHtml = read('live-event.html');
const docs = read('docs/ten-live-ask-editorial.md');

test('all ten-live-ask files exist', () => {
  for (const f of FILES) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
});

test('migration is additive and idempotent, with no seed data', () => {
  assert.equal((sql.match(/create table if not exists public\.ten_/g) || []).length, 3);
  assert.match(sql, /create or replace view public\.ten_reader_questions_public/);
  assert.match(sql, /create index if not exists/);
  assert.match(sql, /add column if not exists/);
  assert.ok((sql.match(/drop policy if exists/g) || []).length >= 3);
  assert.ok((sql.match(/drop trigger if exists/g) || []).length >= 2);
  assert.doesNotMatch(sql, /insert into public\.ten_/i);
  assert.doesNotMatch(sql, /drop table|truncate/i);
});

test('live event schema: slug, status check, cascade updates, article link', () => {
  assert.match(sql, /slug text not null unique/);
  assert.match(sql, /status text not null default 'active' check \(status in \('active', 'closed'\)\)/);
  assert.match(sql, /event_id uuid not null references public\.ten_live_events\(id\) on delete cascade/);
  assert.match(sql, /article_id uuid references public\.articles\(id\) on delete set null/);
  for (const col of ['title_ar', 'title_en', 'summary_ar', 'summary_en', 'category',
    'country', 'image_url', 'headline_ar', 'body_ar', 'what_changed_ar',
    'what_changed_en', 'source_name', 'source_url', 'published_at']) {
    assert.ok(sql.includes(col), col);
  }
});

test('editorial filter is enforced: only published WRLDLINE NEWS articles attach', () => {
  assert.match(sql, /a\.source_name = 'WRLDLINE NEWS'/);
  assert.match(sql, /a\.editorial_status = 'published'/);
  assert.match(sql, /ten_live_event_updates_article_guard/);
});

test('live events: RLS on, public read only, no public write policy', () => {
  for (const table of ['ten_live_events', 'ten_live_event_updates', 'ten_reader_questions']) {
    assert.match(sql, new RegExp('alter table public\\.' + table + ' enable row level security'));
  }
  assert.match(sql, /revoke all on public\.ten_live_events from public, anon, authenticated/);
  assert.match(sql, /grant select on public\.ten_live_events to anon, authenticated/);
  assert.match(sql, /grant select on public\.ten_live_event_updates to anon, authenticated/);
  assert.doesNotMatch(sql, /grant (insert|update|delete)[^;]*ten_live/);
  assert.doesNotMatch(sql, /create policy[^;]*ten_live[^;]*for (insert|update|delete)/);
  // Future-dated updates stay hidden until published.
  assert.match(sql, /published_at <= now\(\)/);
});

test('reader questions: length/status checks and answered consistency', () => {
  assert.match(sql, /check \(char_length\(btrim\(question\)\) between 10 and 500\)/);
  assert.match(sql, /status text not null default 'new' check \(status in \('new', 'answered', 'rejected'\)\)/);
  assert.match(sql, /ten_reader_questions_answered_consistent/);
  assert.match(sql, /ten_reader_questions_link_limit/);
});

test('reader questions: anon insert-only, no select on base table, email hidden', () => {
  assert.match(sql, /revoke all on public\.ten_reader_questions from public, anon, authenticated/);
  assert.match(sql, /grant insert \(question, topic, lang, contact_email, status,\s+answer_ar, answer_en, answered_at\)\s+on public\.ten_reader_questions to anon/);
  assert.doesNotMatch(sql, /grant select on public\.ten_reader_questions to/);
  assert.doesNotMatch(sql, /create policy[^;]*ten_reader_questions[^;]*for select/);
  // Insert policy pins a fresh, unanswered question: no self-publishing.
  assert.match(sql, /for insert to anon\s+with check \(\s+status = 'new'\s+and answer_ar is null\s+and answer_en is null\s+and answered_at is null/);
});

test('public view exposes answered rows only and never contact_email', () => {
  const view = sql.slice(sql.indexOf('create or replace view public.ten_reader_questions_public'));
  const definition = view.slice(0, view.indexOf(';'));
  assert.match(definition, /security_barrier = true/);
  assert.match(definition, /select id, question, topic, lang, answer_ar, answer_en, answered_at/);
  assert.match(definition, /where status = 'answered'/);
  assert.doesNotMatch(definition, /contact_email/);
  assert.match(sql, /grant select on public\.ten_reader_questions_public to anon, authenticated/);
});

test('live page: slug/id detail, active list, what-changed, timeline, sources, states', () => {
  assert.match(liveJs, /params\.get\("slug"\)/);
  assert.match(liveJs, /params\.get\("id"\)/);
  assert.match(liveJs, /status: "eq\.active"/);
  assert.match(liveJs, /rpc\/public_live_event_updates/);
  assert.ok(liveJs.includes('وش تغيّر من آخر تحديث؟'));
  assert.ok(liveJs.includes('What changed since the last update?'));
  assert.ok(liveJs.includes('لا يوجد حدث حي نشط الآن'));
  assert.ok(liveJs.includes('No active live event right now'));
  assert.ok(liveJs.includes('تعذّر تحميل الحدث الحي'));
  assert.match(liveJs, /\/ten_live_events/);
  assert.doesNotMatch(liveJs, /\/ten_live_event_updates/);
  assert.doesNotMatch(liveJs, /innerHTML/);
});

test('ask page: real insert, no auto-publish promise, answered from view only', () => {
  assert.match(askJs, /fetch\(API \+ "\/ten_reader_questions", \{\s+method: "POST"/);
  assert.match(askJs, /Prefer: "return=minimal"/);
  assert.match(askJs, /status: "new"/);
  assert.ok(askJs.includes('سؤالك وصل'));
  assert.ok(askJs.includes('لن يُنشر تلقائياً'));
  assert.ok(askJs.includes('will not be published automatically'));
  assert.match(askJs, /ten_reader_questions_public/);
  assert.doesNotMatch(askJs, /select=[^"]*contact_email/);
  assert.ok(askJs.includes('لا توجد إجابات منشورة بعد'));
  assert.doesNotMatch(askJs, /innerHTML/);
});

test('ask spam friction: honeypot unsent, min fill time, link cap, cooldown', () => {
  assert.match(askHtml, /id="askWebsite"[^>]*tabindex="-1"/);
  assert.match(askHtml, /aria-hidden="true"/);
  assert.match(askJs, /if \(honeypot\)/);
  // Honeypot value is never part of the JSON payload.
  const payload = askJs.slice(askJs.indexOf('body: JSON.stringify'), askJs.indexOf('signal: AbortSignal'));
  assert.doesNotMatch(payload, /website|honeypot/);
  assert.match(askJs, /MIN_FILL_MS = 3000/);
  assert.match(askJs, /countLinks\(question\) > 1/);
  assert.match(askJs, /question\.length < 10 \|\| question\.length > 500/);
  assert.match(askJs, /COOLDOWN_MS = 60 \* 1000/);
  assert.match(askJs, /localStorage\.getItem\(COOLDOWN_KEY\)/);
});

test('live event page canonicalizes each event URL instead of collapsing all views to the list', () => {
  assert.match(liveJs, /function applySeo\(\)/);
  assert.match(liveJs, /if \(slug\) baseQuery\.set\("slug", slug\)/);
  assert.match(liveJs, /else if \(id\) baseQuery\.set\("id", id\)/);
  assert.match(liveJs, /const canonical = lang === "en" \? english : base/);
  assert.match(liveJs, /link\.href = canonical/);
  assert.match(liveJs, /\[\["ar", base\], \["en", english\], \["x-default", base\]\]/);
  assert.match(liveJs, /page\.url = canonical/);
  assert.match(liveJs, /trail\["@id"\] = canonical \+ "#breadcrumb"/);
  assert.match(liveHtml, /<script src="live-event\.js\?v=20261218-live-fixes" defer><\/script>/);
});

test('both pages are Arabic RTL by default with ?lang=en, publishable key only', () => {
  for (const html of [liveHtml, askHtml]) {
    assert.match(html, /<html lang="ar" dir="rtl"(?: data-theme="light")?>/);
    assert.match(html, /\?lang=en/);
    assert.match(html, /design\.css/);
  }
  for (const js of [liveJs, askJs]) {
    assert.match(js, /params\.get\("lang"\) === "en"/);
    assert.match(js, /https:\/\/vmaxbnogmmfyrcucapnq\.supabase\.co\/rest\/v1/);
    assert.match(js, /sb_publishable_/);
    assert.doesNotMatch(js, /sb_secret_/);
  }
});

test('editorial docs cover creating/updating/closing events and weekly ask cycle', () => {
  assert.match(docs, /insert into public\.ten_live_events/);
  assert.match(docs, /insert into public\.ten_live_event_updates/);
  assert.match(docs, /status='closed'/);
  assert.match(docs, /what_changed_ar/);
  assert.match(docs, /status = 'answered'/);
  assert.match(docs, /status = 'rejected'/);
  assert.ok(docs.includes('لا أرشيف RSS'));
  assert.ok(docs.includes('لن يُنشر') || docs.includes('لا يُنشر شيء تلقائياً'));
});
