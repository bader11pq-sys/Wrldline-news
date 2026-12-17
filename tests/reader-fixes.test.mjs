import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const root = new URL("..", import.meta.url).pathname;
const read = (f) => readFileSync(root + f, "utf8");
const require = createRequire(import.meta.url);
const discovery = require(root + "reader-discovery.js");

test("legacy article.html redirects uuid ids to /news/<id>", () => {
  const html = read("article.html");
  assert.ok(html.includes('"/news/"+id.toLowerCase()'));
  assert.ok(html.includes("location.replace(target)"));
});

test("dossiers compute relative time at read time, never frozen 0 minutes", () => {
  for (const f of ["dossier/hormuz-closure-2026.html", "dossier/bab-al-mandab-2026.html",
                   "dossier/qatarenergy-lng-2026.html", "dossier/opec-plus-december-2026.html"]) {
    const html = read(f);
    assert.ok(!html.includes("قبل 0 دقيقة"), f);
    assert.match(html, /data-relative-time="2026-11-22T/, f);
  }
});

test("war room hides raw machine event types and pluralises Arabic counts", () => {
  const js = read("war-room.js");
  assert.ok(!js.includes("esc(c.event_type)"));
  assert.ok(js.includes("humanTitle(c)"));
  assert.ok(js.includes("طبقة واحدة"));
});

test("related coverage follows topic, not section or country alone", () => {
  const current = { id: "1", cat: "politics", eventCountryCode: "IR",
    title: "ناقلة تصاب بمقذوف مجهول قرب مضيق هرمز", summary: "أصيبت ناقلة نفط أثناء خروجها من هرمز" };
  const pool = [
    { id: "2", cat: "politics", eventCountryCode: "LB", title: "بيروت تستعد لموسم الأعياد", summary: "أسواق العاصمة اللبنانية", published_at: "2026-12-17T06:00:00Z" },
    { id: "3", cat: "economy", eventCountryCode: "OM", title: "حركة الناقلات في هرمز تتراجع بعد الحادث", summary: "ناقلة أخرى غيّرت مسارها قرب المضيق", published_at: "2026-12-17T05:00:00Z" },
  ];
  const out = discovery.related(pool, current);
  assert.deepEqual(out.map(a => a.id), ["3"]);
});

test("shorts without a photo centre their copy instead of a dark void", () => {
  assert.ok(read("shorts.js").includes("has-no-image"));
  assert.ok(read("shorts.css").includes(".shorts-slide.has-no-image"));
});
