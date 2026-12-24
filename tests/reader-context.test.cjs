"use strict";
/* A cold reader's article page: why it matters before the sourcing, and a way
 * into the running story.
 *
 * The live article page put «لماذا يهم؟» after «ما المصدر؟», and it gave no
 * route from a single story to the event file it belongs to. These tests hold
 * both fixes, and the matching rule that decides which file a headline belongs
 * to without guessing.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const worker = read("cloudflare/workers/wrldline-public/worker.js");
const css = read("public-news.css");
const generated = read("cloudflare/workers/wrldline-public/dossiers.generated.js");

function loadDossiers() {
  // The generated file is an ES module; read it as JSON-ish for the assertion.
  const match = generated.match(/export const DOSSIERS = (\[[\s\S]*\]);/);
  assert.ok(match, "dossiers.generated.js must export DOSSIERS");
  return JSON.parse(match[1]);
}

test("why-it-matters now comes before the sourcing section", () => {
  const why = worker.indexOf('data-reader-step="why"');
  const source = worker.indexOf('data-reader-step="source"');
  const known = worker.indexOf('data-reader-step="known"');
  assert.ok(why > 0 && source > 0 && known > 0, "all three sections exist");
  assert.ok(why < source, "the why section must precede the source section");
  assert.ok(known < why, "the why section follows what we know");
});

test("the article page offers the event file it belongs to", () => {
  assert.match(worker, /matchDossier\(article, DOSSIERS\)/);
  assert.match(worker, /class="public-news-follow-file"/);
  assert.match(worker, /href="\/dossier\/\$\{encodeURIComponent\(dossier\.slug\)\}\.html"/);
  const follow = worker.indexOf("${followFile}");
  const why = worker.indexOf('data-reader-step="why"');
  assert.ok(follow > 0 && follow < why, "the file link sits above why it matters");
});

test("the follow-file link is styled", () => {
  assert.match(css, /\.public-news-follow-file\{/);
  assert.match(css, /\.public-news-follow-file a\{/);
});

test("the generated dossier index carries the live files and their keywords", () => {
  const dossiers = loadDossiers();
  assert.ok(dossiers.length >= 4, `expected the four live files, saw ${dossiers.length}`);
  for (const dossier of dossiers) {
    assert.ok(dossier.slug && dossier.shortTitle, "every file has a slug and a short title");
    assert.ok(Array.isArray(dossier.keywords) && dossier.keywords.length >= 2, `${dossier.slug} needs keywords`);
  }
  assert.ok(dossiers.some((d) => d.slug === "hormuz-closure-2026"), "the Hormuz file is present");
});

test("matching needs two keyword hits and prefers the closer file", async () => {
  const { matchDossier } = await import("../cloudflare/workers/wrldline-public/dossier-match.js");
  const dossiers = loadDossiers();
  const hormuz = matchDossier({ title: "برنت يرتفع مع ضربات هرمز وإغلاق المضيق", summary: "إيران تهدد الملاحة في الخليج" }, dossiers);
  assert.equal(hormuz && hormuz.slug, "hormuz-closure-2026");
  assert.equal(matchDossier({ title: "مباراة كرة قدم في مدريد", summary: "الدوري الإسباني" }, dossiers), null);
  assert.equal(matchDossier({ title: "إيران تعلن عن اتفاق نووي", summary: "طهران" }, dossiers), null, "a single passing mention must not claim a file");
});

test("a market round-up does not claim an event file", async () => {
  const { matchDossier } = await import("../cloudflare/workers/wrldline-public/dossier-match.js");
  const dossiers = loadDossiers();
  const cases = [
    { title: "بورصات الخليج متباينة عند إغلاق الأربعاء: السعودية تنخفض 0.5% والنفط يهبط أكثر من دولارين",
      summary: "تراجع سهم معادن 0.4% وأرامكو 0.2% في السعودية، وإعمار العقارية 0.3% في دبي، بينما ارتفعت البحرين والكويت 0.1% لكل منهما." },
    { title: "الراجحي كابيتال: اقتصاد السعودية ينكمش نحو 2 بالمئة في 2026 ثم ينمو أكثر من 7 بالمئة في 2027",
      summary: "تقرير عن توقعات النفط والاقتصاد السعودي." },
    { title: "السعودية تدفع 224.5 مليون ريال لموازنة اليمن: الدفعة الرابعة لرواتب موظفي الدولة",
      summary: "دعم اقتصادي يمني." },
    { title: "تاسي يغلق مستقراً عند 9889 نقطة بمزاد أخير أنقذه، وأسواق الخليج تتراجع والكويت الأسوأ",
      summary: "جلسة تداول خليجية." },
  ];
  for (const article of cases) {
    assert.equal(matchDossier(article, dossiers), null, `must not claim a file: ${article.title.slice(0, 40)}`);
  }
});

test("the signature term still finds the file it belongs to", async () => {
  const { matchDossier } = await import("../cloudflare/workers/wrldline-public/dossier-match.js");
  const dossiers = loadDossiers();
  const tanker = matchDossier({ title: "4 ناقلات نفط تنفجر وتشتعل شرق هرمز", summary: "إيران تحذر من الأسوأ" }, dossiers);
  assert.equal(tanker && tanker.slug, "hormuz-closure-2026");
  const houthi = matchDossier({ title: "التحالف يعترض مسيّرة حوثية قرب باب المندب", summary: "البحر الأحمر" }, dossiers);
  assert.equal(houthi && houthi.slug, "bab-al-mandab-2026");
});
