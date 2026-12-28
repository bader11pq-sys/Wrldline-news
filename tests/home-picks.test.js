import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorker, resetHomePicksCache } from "../cloudflare/workers/wrldline-public/worker.js";

const RPC_PATH = "/rest/v1/rpc/public_home_news_recent_v3";
const isFeedCall = (url) => { try { return new URL(url).pathname === RPC_PATH; } catch { return false; } };
const page = (block) => `<!doctype html><html><body>${block}</body></html>`;
const STALE = `<!-- FRONT_PAGE_START -->
<section id="heroLayout" class="front-edition" data-language-managed><h2>old picks</h2></section>
        <!-- FRONT_PAGE_END -->`;
const FRESH = `<!-- FRONT_PAGE_START -->
<section id="heroLayout" class="front-edition" data-language-managed><h2>today's edition</h2>
    <span><time datetime="2026-12-28" dir="ltr">2026-12-28</time></span></section>
        <!-- FRONT_PAGE_END -->`;
const CURATED = `<!-- FRONT_PAGE_START -->
<section id="heroLayout" class="front-edition" data-language-managed data-curated="true"><h2>chosen by hand</h2></section>
        <!-- FRONT_PAGE_END -->`;

function row(n, extra = {}) {
  return {
    id: `0000000${n}-1111-4111-8111-111111111111`,
    title: `عنوان ${n}`,
    summary: `ملخص ${n}`,
    ai_summary: `ملخص قصير ${n}.`,
    category: "politics",
    article_translations: [{ lang: "en", title: `Headline ${n}`, summary: `Short summary ${n}.`, translation_status: "published" }],
    ...extra
  };
}

function workerFor(html, { rows = [row(1), row(2), row(3), row(4), row(5)], rpcOk = true } = {}) {
  const seen = [];
  const fetchImpl = async (input) => {
    const url = typeof input === "string" ? input : input.url;
    seen.push(url);
    if (isFeedCall(url)) {
      return rpcOk
        ? new Response(JSON.stringify(rows), { status: 200, headers: { "Content-Type": "application/json" } })
        : new Response("nope", { status: 500 });
    }
    return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  };
  const worker = createWorker({ fetchImpl, now: () => new Date("2026-12-28T05:00:00Z") });
  return { worker, seen };
}

const env = { SUPABASE_URL: "https://vmaxbnogmmfyrcucapnq.supabase.co", SUPABASE_ANON_KEY: "sb_publishable_test" };
const home = () => new Request("https://al-ghaib.us.ci/");

test("the homepage block is filled from the newest originals", async () => {
  const { worker, seen } = workerFor(page(STALE));
  const response = await worker.fetch(home(), env);
  const body = await response.text();
  assert.equal(response.headers.get("X-Wrldline-Picks"), "live");
  assert.match(body, /data-front-picks="live"/);
  assert.doesNotMatch(body, /old picks/);
  assert.match(body, /00000001-1111-4111-8111-111111111111/);
  assert.match(body, /Headline 1/, "the reviewed English edition reaches the card");
  assert.match(body, /Short summary 1\./, "the summary is a whole sentence");
  assert.equal(seen.filter(isFeedCall).length, 1);
});

test("an edition from today is left exactly as it is", async () => {
  const { worker, seen } = workerFor(page(FRESH));
  const response = await worker.fetch(home(), env);
  const body = await response.text();
  assert.match(body, /today's edition/);
  assert.equal(response.headers.get("X-Wrldline-Picks"), null);
  assert.equal(seen.some(isFeedCall), false, "a current edition costs no feed call");
});

test("a curated block is left exactly as it is", async () => {
  const { worker, seen } = workerFor(page(CURATED));
  const response = await worker.fetch(home(), env);
  const body = await response.text();
  assert.match(body, /chosen by hand/);
  assert.equal(response.headers.get("X-Wrldline-Picks"), null);
  assert.equal(seen.some(isFeedCall), false, "a curated block costs no feed call");
});

test("a failing feed leaves the static block in place", async () => {
  resetHomePicksCache();
  const { worker } = workerFor(page(STALE), { rpcOk: false });
  const response = await worker.fetch(home(), env);
  const body = await response.text();
  assert.match(body, /old picks/);
  assert.equal(response.headers.get("X-Wrldline-Picks"), null);
});

test("other paths are proxied untouched", async () => {
  const { worker, seen } = workerFor(page(STALE));
  const response = await worker.fetch(new Request("https://al-ghaib.us.ci/about.html"), env);
  assert.match(await response.text(), /old picks/);
  assert.equal(seen.some(isFeedCall), false);
});
