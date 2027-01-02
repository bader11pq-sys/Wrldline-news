// One verification grade for every surface (verification-grade.js).
// Run: node --test tests/verification-grade.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import gradeApi from "../verification-grade.js";
import tenApi from "../article-ten.js";

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(here, "..", f), "utf8");

// The exact shape behind Badr's screenshot: Trump/Eisenkot story,
// verification="multi", trust still unconfirmed, two crossed sources.
const trump = {
  verification: "multi", editorial_trust_status: "unconfirmed",
  verification_source_count: 2, verification_independent_count: 2,
  raw: { verification: "multi", editorial_trust_status: "unconfirmed", verification_source_count: 2 }
};

test("two crossed sources: «مصادر متعددة», neither confirmed nor unconfirmed", () => {
  const g = gradeApi.grade(trump, "ar");
  assert.equal(g.state, "multi");
  assert.equal(g.label, "مصادر متعددة");
  assert.equal(g.color, "#2563eb");
  assert.equal(gradeApi.grade(trump, "en").label, "Multiple sources");
  // The count alone never grades anything (Badr, 2026-12-23).
  assert.equal(gradeApi.grade({ editorial_trust_status: "unconfirmed", verification_source_count: 2 }).state, "unconfirmed");
  // The verification box agrees, word for word.
  const box = tenApi.verificationModel(trump, "ar");
  assert.equal(box.state, "multi");
  assert.match(box.text, /^مصادر متعددة · 2 مصدر مستقل/);
  assert.doesNotMatch(box.text, /مؤكد/);
});

test("confirmed only from editorial trust, disputed wins, review downgrades to multi", () => {
  assert.equal(gradeApi.grade({ verification: "multi", editorial_trust_status: "confirmed", verification_source_count: 2 }).state, "confirmed");
  assert.equal(gradeApi.grade({ verification: "multi", editorial_trust_status: "confirmed", trust_needs_review: true, verification_source_count: 2 }).state, "multi");
  assert.equal(gradeApi.grade({ verification: "multi", editorial_trust_status: "disputed", verification_source_count: 5 }).state, "disputed");
  assert.equal(gradeApi.grade({ verification: "unconfirmed", verification_source_count: 0 }).state, "unconfirmed");
  assert.equal(gradeApi.grade({ verification: "preliminary" }).label, "أولي");
  assert.equal(gradeApi.grade({}).label, "غير مؤكد");
});

test("honest grades: explicit lower grade beats stale count, official statement confirms", () => {
  // 2026-12-17: the desk downgraded inflated multi claims; a leftover
  // source_count of 2-3 must not resurrect «مصادر متعددة» anywhere.
  assert.equal(gradeApi.grade({ verification: "single", verification_source_count: 3 }).state, "single");
  assert.equal(gradeApi.grade({ verification: "preliminary", verification_source_count: 2 }).state, "preliminary");
  // A recorded count is display only: it never speaks over the desk's grade.
  assert.equal(gradeApi.grade({ verification: "unconfirmed", verification_source_count: 2 }).state, "unconfirmed");
  assert.equal(gradeApi.grade({ verification: "unconfirmed", verification_source_count: 1 }).state, "unconfirmed");
  assert.equal(gradeApi.grade({ verification: "single" }).label, "مصدر واحد");
  // Documented official statement (one source, the authority itself).
  assert.equal(gradeApi.grade({ verification: "official_confirmed", verification_source_count: 1 }).state, "confirmed");
  // War-room feed carries only the verification text: states survive.
  assert.equal(gradeApi.grade({ verification: "multi" }).state, "multi");
  assert.equal(gradeApi.grade({ verification: "preliminary" }).state, "preliminary");
});

test("documented sources alone never raise the badge (Badr, 2026-12-23)", () => {
  // His answer to the grade question: public documented sources by themselves
  // do not raise the badge, and a corroborating link is not a second source.
  const twoDomains = {
    verification: "unconfirmed", editorial_trust_status: "unconfirmed",
    sources: [
      { name: "الجزيرة نت", url: "https://www.aljazeera.net/news/2026/12/23/a" },
      { name: "أسوشيتد برس", url: "https://apnews.com/article/b" }
    ]
  };
  assert.equal(gradeApi.grade(twoDomains, "ar").state, "unconfirmed");
  assert.equal(gradeApi.grade(twoDomains, "ar").label, "غير مؤكد");
  // The count is still reported for the panels that state how many were read.
  assert.equal(gradeApi.grade(twoDomains, "ar").sourceCount, 2);
  // One documented source is not a badge either.
  assert.equal(gradeApi.grade({
    verification: "unconfirmed",
    sources: [{ name: "رويترز", url: "https://www.reuters.com/world/x" }]
  }, "ar").state, "unconfirmed");
  // The same domain cited twice is one source, not two.
  const sameDomain = {
    verification: "unconfirmed",
    sources: [
      { name: "الجزيرة نت", url: "https://www.aljazeera.net/a" },
      { name: "الجزيرة نت", url: "https://www.aljazeera.net/b" }
    ]
  };
  assert.equal(gradeApi.grade(sameDomain, "ar").sourceCount, 1);
  assert.equal(gradeApi.grade(sameDomain, "ar").state, "unconfirmed");
  // A desk grade still speaks: multi recorded by the desk stays multi.
  assert.equal(gradeApi.grade({ verification: "multi", sources: twoDomains.sources }).state, "multi");
});

test("every surface calls the one grade function, none re-derives labels", () => {
  for (const f of ["script.js", "article-ten.js", "article-trust.js", "intelligence.js",
                   "shorts.js", "war-room.js", "feed-model.js"]) {
    assert.match(read(f), /WRLDLINE_VERIFICATION|verification-grade\.js/, f);
  }
  // The old contradictory label maps are gone.
  assert.doesNotMatch(read("intelligence.js"), /مؤكد بمصدرين/);
  assert.doesNotMatch(read("shorts.js"), /متعدد المصادر، غير مؤكد/);
  assert.doesNotMatch(read("script.js"), /تعدد المصادر لا يعني التأكيد/);
  // normalizeArticle no longer overwrites verification with the trust status.
  assert.doesNotMatch(read("script.js"), /verification:a\.editorial_trust_status\|\|a\.verification/);
  // Worker SSR uses the same name for the same grade.
  assert.match(read("cloudflare/workers/wrldline-public/worker.js"), /"مصادر متعددة"/);
  // Pages load the canonical module before the surfaces that use it.
  assert.ok(read("index.html").indexOf("verification-grade.js") < read("index.html").indexOf("article-ten.js"));
  assert.ok(read("shorts.html").indexOf("verification-grade.js") < read("shorts.html").indexOf("shorts.js"));
});

test("a reprint is not a second source: syndication hosts and same-publisher subdomains", () => {
  const reprint = {
    verification: "unconfirmed",
    sources: [["Reuters", "https://www.reuters.com/world/story-1"], ["MSN", "https://www.msn.com/en-us/news/story-1"]]
  };
  // The MSN copy is the same report: one documented publisher, «مصدر واحد».
  assert.equal(gradeApi.grade(reprint, "ar").state, "single");
  assert.equal(gradeApi.grade(reprint, "ar").sourceCount, 1);
  // Same newsroom on two hostnames is still one source.
  const subdomains = {
    verification: "unconfirmed",
    sources: [["CNN", "https://edition.cnn.com/a"], ["CNN", "https://www.cnn.com/b"]]
  };
  assert.equal(gradeApi.grade(subdomains, "ar").state, "single");
  // Two genuinely different publishers still grade «مصادر متعددة».
  const crossed = {
    verification: "unconfirmed",
    sources: [["Reuters", "https://www.reuters.com/world/story-1"], ["AP", "https://apnews.com/article/story-1"]]
  };
  assert.equal(gradeApi.grade(crossed, "ar").state, "multi");
  assert.equal(gradeApi.grade(crossed, "ar").sourceCount, 2);
  // A two-label public suffix keeps its registrable domain.
  assert.equal(gradeApi.grade({
    verification: "unconfirmed",
    sources: [["BBC", "https://www.bbc.co.uk/news/a"], ["BBC", "https://news.bbc.co.uk/b"]]
  }, "ar").sourceCount, 1);
  // Only a reprint host and nothing else: no documented publisher at all.
  assert.equal(gradeApi.grade({ verification: "unconfirmed", sources: [["Yahoo", "https://news.yahoo.com/x"]] }, "ar").state, "unconfirmed");
  assert.equal(gradeApi.publisherKey("edition.cnn.com"), "cnn.com");
  assert.equal(gradeApi.publisherKey("news.yahoo.com"), "");
});
