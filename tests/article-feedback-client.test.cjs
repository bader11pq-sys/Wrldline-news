// The vote is sent once per article per browser: the client remembers the answer,
// never asks again after success, and leaves the buttons usable if the request fails.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const ROOT = path.resolve(__dirname, "..");
const SOURCE = fs.readFileSync(path.join(ROOT, "public-news.js"), "utf8");
const id = "10000000-0000-4000-8000-000000000001";
const canonical = "https://al-ghaib.us.ci/news/" + id;

function page() {
  return new JSDOM(`<!doctype html><html lang="ar"><head><link rel="canonical" href="${canonical}"></head><body>
    <article data-public-article data-article-id="${id}" data-category="world">
      <h1>عنوان الخبر</h1>
      <div class="public-news-summary" data-reading-lead><p>ملخص منشور.</p></div>
      <div class="public-news-actions"><a href="${canonical}">الرابط الدائم للخبر</a></div>
      <span class="public-news-status" id="publicNewsStatus" role="status" aria-live="polite"></span>
      <section class="pn-feedback" data-article-feedback data-feedback-article="${id}">
        <p class="pn-feedback-q" id="pnFeedbackQ">هل أفادك هذا الخبر؟</p>
        <div class="pn-feedback-btns" role="group" aria-labelledby="pnFeedbackQ">
          <button type="button" class="pn-feedback-btn" data-feedback-vote="useful" aria-pressed="false">أفادني</button>
          <button type="button" class="pn-feedback-btn" data-feedback-vote="not_useful" aria-pressed="false">لم يفدني</button>
        </div>
        <p class="pn-feedback-thanks" data-feedback-thanks role="status" aria-live="polite" hidden>شكراً، سُجّل رأيك.</p>
      </section>
    </article></body></html>`, { url: canonical, runScripts: "outside-only" });
}

function boot(dom, fetchImpl) {
  const { window } = dom;
  window.fetch = fetchImpl;
  window.AbortSignal.timeout = () => undefined;
  window.eval(SOURCE);
  return window;
}

const votes = calls => calls.filter(call => String(call.url).includes("/article-feedback"));

test("one vote is sent with the article id, the answer and the edition", async () => {
  const calls = [];
  const dom = page();
  const window = boot(dom, async (url, init) => {
    calls.push({ url, body: init && init.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ ok: true }), { status: 202 });
  });
  const button = window.document.querySelector('[data-feedback-vote="useful"]');
  button.click();
  await new Promise(resolve => setImmediate(resolve));
  const sent = votes(calls);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].body, { article_id: id, vote: "useful", locale: "ar" });
  const feedback = window.document.querySelector("[data-article-feedback]");
  assert.equal(feedback.dataset.state, "done");
  assert.equal(window.document.querySelector("[data-feedback-thanks]").hidden, false);
  assert.equal(button.getAttribute("aria-pressed"), "true");
  assert.equal(window.localStorage.getItem("wrldline:feedback:" + id), "useful");
  // A second click on the other button is ignored after a recorded answer.
  window.document.querySelector('[data-feedback-vote="not_useful"]').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(votes(calls).length, 1);
});

test("a recorded answer is restored on the next visit without asking again", () => {
  const dom = page();
  dom.window.localStorage.setItem("wrldline:feedback:" + id, "not_useful");
  let requested = 0;
  const window = boot(dom, async () => { requested++; return new Response("{}", { status: 202 }); });
  const feedback = window.document.querySelector("[data-article-feedback]");
  assert.equal(feedback.dataset.state, "done");
  assert.equal(window.document.querySelector('[data-feedback-vote="not_useful"]').getAttribute("aria-pressed"), "true");
  assert.equal(window.document.querySelector("[data-feedback-thanks]").hidden, false);
  assert.equal(requested, 0);
});

test("a failed send keeps the buttons usable and says so quietly", async () => {
  const dom = page();
  const window = boot(dom, async () => new Response(JSON.stringify({ error: "rate_limited" }), { status: 429 }));
  const button = window.document.querySelector('[data-feedback-vote="useful"]');
  button.click();
  await new Promise(resolve => setImmediate(resolve));
  const feedback = window.document.querySelector("[data-article-feedback]");
  assert.notEqual(feedback.dataset.state, "done");
  assert.equal(button.disabled, false);
  assert.equal(window.document.querySelector("[data-feedback-thanks]").hidden, true);
  assert.equal(window.localStorage.getItem("wrldline:feedback:" + id), null);
  assert.match(window.document.getElementById("publicNewsStatus").textContent, /تعذّر تسجيل رأيك/);
});
