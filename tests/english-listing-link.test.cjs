// An English reader browsing the English listing keeps English on the story
// page, but only where a reviewed English edition exists. The listing used to
// carry the choice in a fragment, which never reaches the worker, so the story
// opened in Arabic with no way back.
// Run: node --test tests/english-listing-link.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadWorkerModule } = require("./helpers/load-worker.mjs");

const ROOT = path.resolve(__dirname, "..");
const NOW = new Date("2026-12-22T18:00:00.000Z");
const ORIGIN = "https://al-ghaib.us.ci";
const ENV = { SUPABASE_URL: "https://fixture.supabase.co", SUPABASE_ANON_KEY: "sb_publishable_fixture", PUBLIC_TRUST_ENABLED: "true" };
const modulePromise = loadWorkerModule(path.join(ROOT, "cloudflare/workers/wrldline-public"));
const ID = "11111111-1111-4111-8111-111111111111";

const article = {
  id: ID,
  title: "خبر منشور بالعربية",
  summary: "ملخص عربي منشور مع تفاصيل مسندة إلى مصادر موثقة.",
  published_at: "2026-12-22T16:00:00.000Z",
  editorial_status: "published",
  audience_lane: "arabic",
  lang: "ar",
  source_language: "ar",
  source_name: "WRLDLINE NEWS",
  url: "https://example.com/story",
  category: "politics",
  country: "السودان"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

function fixture({ reviewedTranslation }) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    if (url instanceof Request) return new Response("origin", { status: 200 });
    const name = new URL(url).pathname.split("/").at(-1);
    calls.push(name);
    const args = JSON.parse(options.body);
    if (name === "public_news_article") return json([article]);
    if (name === "public_news_article_intelligence") return json([]);
    if (name === "get_public_article_trust") {
      return json(reviewedTranslation ? { reviewed_translation: { title: "Kassala mine collapse" } } : { reviewed_translation: null });
    }
    if (name === "public_related_articles") return json([]);
    if (name === "public_news_list") return json([article]);
    return json([]);
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

async function get(fetchImpl, pathname) {
  const worker = (await modulePromise).createWorker({ fetchImpl, now: () => NOW });
  return worker.fetch(new Request(ORIGIN + pathname), ENV);
}

test("an English listing link carries the choice where the server can see it", async () => {
  const res = await get(fixture({ reviewedTranslation: true }), "/news/?lang=en");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, new RegExp(`href="${ORIGIN}/news/${ID}\\?lang=en"`), "the card link carries ?lang=en, not a fragment");
  assert.doesNotMatch(html, /#lang=en/, "no fragment-only edition choice is emitted");
});

test("a reviewed English edition keeps the reader in English", async () => {
  const f = fixture({ reviewedTranslation: true });
  const res = await get(f, `/news/${ID}?lang=en`);
  assert.equal(res.status, 308, "calls: " + f.calls.join(","));
  assert.equal(res.headers.get("Location"), `${ORIGIN}/en/${ID}`, "calls: " + f.calls.join(","));
});

test("without a reviewed edition the reader falls back to the Arabic page", async () => {
  const res = await get(fixture({ reviewedTranslation: false }), `/news/${ID}?lang=en`);
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("Location"), `${ORIGIN}/news/${ID}`, "the choice is dropped rather than sending the reader to a refusal");
});

test("the Arabic story route is unchanged", async () => {
  const res = await get(fixture({ reviewedTranslation: true }), `/news/${ID}`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<h1/, "the story renders");
});
