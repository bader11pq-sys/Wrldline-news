const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const catalog = JSON.parse(fs.readFileSync(path.join(root, "source-catalog.json"), "utf8"));
const ingest = fs.readFileSync(path.join(root, "supabase/functions/wrldline-news-ingest/index.ts"), "utf8");
const breaking = fs.readFileSync(path.join(root, "supabase/functions/breaking-news-monitor/index.ts"), "utf8");
const ingestCli = fs.readFileSync(path.join(root, "bot-ingest.js"), "utf8");
const breakingCli = fs.readFileSync(path.join(root, "bot-breaking.js"), "utf8");
const publicScript = fs.readFileSync(path.join(root, "script.js"), "utf8");

test("the archived RSS catalog remains intact but is not an active collection source", () => {
  assert.equal(catalog.length, 80);
  const urls = catalog.map((source) => source.url);
  assert.equal(new Set(urls).size, 80);
  assert.ok(catalog.every((source) => /^https?:\/\//i.test(source.url)));
  assert.ok(catalog.every((source) => source.name && source.lang && source.pipeline === "general"));
  assert.equal(catalog.filter((source) => source.lang === "ar").length, 68);
  assert.equal(catalog.filter((source) => source.lang === "en").length, 12);
});

test("general RSS ingestion is re-enabled provider-free, old articles untouched", () => {
  // Re-enabled 2026-12-16: RSS + keyword rules, no AI providers.
  assert.doesNotMatch(ingest, /RSS_INGESTION_DISABLED/);
  assert.match(ingest, /mode==="general"\?await runGeneral\(\)/);
  assert.match(ingest, /classifyByRules/);
  assert.match(ingest, /extractiveSummary/);
  assert.doesNotMatch(ingest, /groq|openrouter|gemini|deepl|firecrawl/i);
  assert.match(ingestCli, /WRLDLINE_RSS_DISABLED/);
});

test("breaking RSS collection Edge Function and CLI are explicitly disabled", () => {
  assert.match(breaking, /RSS_INGESTION_DISABLED/);
  assert.match(breaking, /status: 410/);
  assert.match(breaking, /Existing articles remain untouched/);
  assert.match(breakingCli, /WRLDLINE_RSS_BREAKING_DISABLED/);
  assert.doesNotMatch(breakingCli, /news\.google\.com\/rss|fetch\(/i);
});

test("legacy source predicate stays in Telegram handling, not the public breaking desk", () => {
  assert.ok(publicScript.includes("function isDedicatedBreakingSource(name)"));
  assert.match(publicScript, /!isTelegramArticle\(a\.raw\)\|\|\(a\.isBreaking===true&&isDedicatedBreakingSource/);
  assert.doesNotMatch(publicScript.slice(publicScript.indexOf("function breakingItems"),publicScript.indexOf("function publicArticleURL")),/isDedicatedBreakingSource/);
  assert.equal(publicScript.includes("isBreakingSource"), false);
});
