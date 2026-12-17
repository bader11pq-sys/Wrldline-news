"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("provider-free classification uses rules and leaves reader-impact and watch-next claims empty", () => {
  const classifier = read("supabase/functions/classify-news/index.ts");
  assert.match(classifier, /Provider-free classification/);
  assert.match(classifier, /classifyByRules/);
  assert.match(classifier, /extractiveSummary/);
  assert.match(classifier, /ai_summary:\s*summary/);
  assert.match(classifier, /ai_reader_impact:\s*""/);
  assert.match(classifier, /ai_watch_next:\s*""/);
  assert.match(classifier, /ai_risk_level:\s*"unknown"/);
  assert.match(classifier, /ai_confidence:\s*ruled\.confidence/);
  assert.doesNotMatch(classifier, /generateContent|GEMINI_API_KEY|OPENAI|ANTHROPIC|GROQ/i);
});

test("public pages disclose that model context is not human verification or advice", () => {
  const worker = read("cloudflare/workers/wrldline-public/worker.js");
  assert.match(worker, /public_news_article_intelligence/);
  assert.match(worker, /ai_reader_impact/);
  assert.match(worker, /ai_watch_next/);
  assert.ok(worker.includes("لا يُعد تحققاً بشرياً أو تنبؤاً أو نصيحة مالية شخصية"));
  assert.match(worker, /rows\[0\]\.id === id/);
});
