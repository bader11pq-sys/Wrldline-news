/* Runs the real public Worker through the repository's own loader and asks it
 * for the economy desk in both languages. No network and no credentials: the
 * feed is a fixture, everything else is the shipped code path. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadWorkerModule } from "./helpers/load-worker.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://al-ghaib.us.ci";
const NOW = new Date("2026-12-21T12:00:00.000Z");
const ENV = { SUPABASE_URL: "https://fixture.supabase.co", SUPABASE_ANON_KEY: "sb_publishable_fixture" };
const modulePromise = loadWorkerModule(path.join(ROOT, "cloudflare/workers/wrldline-public"));

const FILES = [
  "/dossier/hormuz-closure-2026.html",
  "/dossier/opec-plus-december-2026.html",
  "/dossier/qatarenergy-lng-2026.html",
  "/dossier/"
];

function fixtureFetch(calls) {
  return async (url, options) => {
    if (url instanceof Request) return new Response("origin", { status: 200 });
    const name = new URL(url).pathname.split("/").at(-1);
    calls.push(name);
    if (name === "public_section_feed") {
      return new Response(JSON.stringify([{
        id: "00000000-0000-4000-8000-000000000001",
        title: "نفط الخليج بعد قرار أوبك+",
        summary: "ملخص قصير لخبر اقتصادي مع تفاصيل مسندة إلى المصدر.",
        lang: "ar", category: "economy", country: "السعودية",
        source_name: "Fixture News", source_url: "https://source.example/story/1",
        published_at: new Date(NOW.getTime() - 3600000).toISOString(),
        verification: "confirmed", editorial_status: "published"
      }]), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
  };
}

async function get(pathname) {
  const calls = [];
  const worker = (await modulePromise).createWorker({ fetchImpl: fixtureFetch(calls), now: () => NOW });
  const res = await worker.fetch(new Request(ORIGIN + pathname), ENV);
  return { res, html: await res.text(), calls };
}

test("the economy desk response carries its three event files in Arabic", async () => {
  const { res, html } = await get("/section/economy");
  assert.equal(res.status, 200);
  assert.match(html, /<html lang="ar"/);
  assert.match(html, /ملفات الأحداث في هذا القسم/);
  for (const href of FILES) assert.ok(html.includes(`href="${href}"`), `economy block links ${href}`);
  assert.match(html, /<h1>الاقتصاد والطاقة<\/h1>/);
});

test("the same block renders in English on ?lang=en", async () => {
  const { res, html } = await get("/section/economy?lang=en");
  assert.equal(res.status, 200);
  assert.match(html, /<html lang="en"/);
  assert.match(html, /Event files on this desk/);
  assert.match(html, /Hormuz: a closed passage/);
  for (const href of FILES) assert.ok(html.includes(`href="${href}"`), `English block links ${href}`);
  assert.ok(!html.includes("ملفات الأحداث في هذا القسم"), "no Arabic heading leaks into the English page");
});

test("the files block sits above the paging nav and below the stories", async () => {
  const { html } = await get("/section/economy");
  const list = html.indexOf('class="public-news-list');
  const block = html.indexOf("economyFilesHeading");
  const paging = html.indexOf('<nav class="public-news-paging"');
  assert.ok(list > 0 && block > list, "block comes after the story list");
  assert.ok(paging > block, "block comes before the paging nav");
});

test("no other desk borrows the economy files", async () => {
  for (const slug of ["politics", "rights", "tech"]) {
    const { html } = await get(`/section/${slug}`);
    assert.ok(!html.includes("economyFilesHeading"), `${slug} has no economy block`);
  }
});
