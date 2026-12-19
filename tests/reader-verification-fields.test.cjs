"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("reader surfaces show verification note and all documented sources", () => {
  const trust = read("article-trust.js");
  assert.match(trust, /record\.verification_note/);
  assert.match(trust, /ملاحظة التحقق/);
  assert.doesNotMatch(trust, /documented\.length > 1/);
  const script = read("script.js");
  assert.match(script, /verification-note/);
  assert.match(script, /المصادر الموثقة وروابط الأدلة/);
  const worker = read("cloudflare/workers/wrldline-public/worker.js");
  assert.match(worker, /"verification_note"/);
  assert.match(worker, /pn-verification-note/);
});

test("why/next labels read ten fields; impact/watch keep their own labels", () => {
  const worker = read("cloudflare/workers/wrldline-public/worker.js");
  assert.match(worker, /ten_why_it_matters_ar/);
  assert.match(worker, /ten_what_next_ar/);
  assert.match(worker, /أثر الخبر على القارئ/);
  assert.match(worker, /ما الذي نتابعه؟/);
  const script = read("script.js");
  assert.doesNotMatch(script, /<h2>لماذا يهم؟<\/h2><p dir="auto">'\+escapeHTML\(a\.aiReaderImpact\)/);
  assert.match(script, /أثر الخبر على القارئ/);
});

test("public RPCs return verification note and why/next", () => {
  const sql = read("supabase/migrations/20261219190000_reader_verification_note_why_next.sql");
  assert.match(sql, /public_news_article/);
  assert.match(sql, /get_public_article_trust/);
  assert.match(sql, /verification_note/);
  assert.match(sql, /ten_why_it_matters_ar/);
});

test("editor validates live-event and dossier slugs before save", () => {
  const admin = read("admin.js");
  assert.match(admin, /slugPattern/);
  assert.match(admin, /ten_live_events.*maybeSingle/s);
  assert.match(admin, /loadSlugLists/);
  const html = read("admin.html");
  assert.match(html, /id="liveEventSlug"[^>]*pattern=/);
  assert.match(html, /id="dossierSlug"[^>]*pattern=/);
  assert.match(html, /id="liveEventSlugs"/);
});
