// Features 2/3/4/8 (article page): pure logic of article-ten.js.
// Run: node --test tests/ten-article.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import api from "../article-ten.js";

const here = dirname(fileURLToPath(import.meta.url));
const UUID = "123e4567-e89b-12d3-a456-426614174000";

// ---- Feature 3: verification badge model --------------------------------

test("badge: two crossed sources are «مصادر متعددة» — neither confirmed nor unconfirmed", () => {
  const m = api.verificationModel(
    { verification: "multi", verification_source_count: 2, raw: { verification: "multi", editorial_trust_status: "unconfirmed", verification_source_count: 2 } },
    "ar"
  );
  assert.equal(m.hasData, true);
  assert.equal(m.state, "multi");
  assert.equal(m.sourceCount, 2);
  assert.match(m.text, /^مصادر متعددة/);
  assert.doesNotMatch(m.text, /مؤكد/);
});

test("badge: single source", () => {
  const m = api.verificationModel(
    { verification: "unconfirmed", verification_source_count: 1, raw: { verification_source_count: 1 } }, "ar");
  assert.match(m.text, /مصدر واحد/);
  const en = api.verificationModel(
    { verification: "unconfirmed", verification_source_count: 1, raw: { verification_source_count: 1 } }, "en");
  assert.match(en.text, /Single source/);
  assert.match(en.text, /Single source/);
});

test("badge: confirmed only when editorial_trust_status confirms, with last-checked time", () => {
  const m = api.verificationModel({
    verification: "multi", verification_source_count: 2,
    verification_updated_at: "2026-12-16T20:00:00Z",
    raw: { verification: "multi", editorial_trust_status: "confirmed", trust_needs_review: false, verification_source_count: 2, verification_updated_at: "2026-12-16T20:00:00Z" }
  }, "ar");
  assert.equal(m.state, "confirmed");
  assert.match(m.text, /مؤكد/);
  assert.match(m.text, /آخر تحقق:/);
  assert.ok(m.updatedLabel.length > 0);
});

test("badge: disputed", () => {
  const m = api.verificationModel(
    { verification: "disputed", verification_source_count: 4, raw: { editorial_trust_status: "disputed" } }, "ar");
  assert.equal(m.state, "disputed");
  assert.match(m.text, /متنازع عليه/);
});

test("badge: no recorded data never claims confirmation (normalizeArticle default)", () => {
  // normalizeArticle() defaults verification to "unconfirmed" with count 0
  // even when the raw row recorded nothing.
  const m = api.verificationModel(
    { verification: "unconfirmed", verification_source_count: 0, verification_updated_at: "", raw: {} }, "ar");
  assert.equal(m.hasData, false);
  assert.equal(m.state, "unknown");
  assert.equal(m.text, "لم تُسجل بيانات تحقق بعد");
});

test("badge: trust_needs_review downgrades a recorded confirmation", () => {
  const m = api.verificationModel({
    verification: "confirmed", verification_source_count: 2,
    raw: { verification: "confirmed", editorial_trust_status: "confirmed", verification_source_count: 2, trust_needs_review: true }
  }, "en");
  assert.equal(m.state, "multi");
});

test("badge: verification=multi never reads as confirmed (multiple sources != confirmation)", () => {
  for (const raw of [
    { verification: "multi", verification_source_count: 5 },
    { verification: "multi", editorial_trust_status: "unconfirmed", verification_source_count: 5 },
    { verification: "multi", editorial_trust_status: "confirmed", trust_needs_review: true, verification_source_count: 5 },
    { verification: "confirmed", verification_source_count: 5 },
    { verification: "field_confirmed", verification_source_count: 5 }
  ]) {
    const m = api.verificationModel({ verification: raw.verification, verification_source_count: 5, raw }, "ar");
    assert.equal(m.state, "multi", JSON.stringify(raw));
    assert.match(m.text, /^مصادر متعددة/);
    assert.doesNotMatch(m.text, /مؤكد/);
  }
  // A documented official statement IS confirmed (desk rule 2026-12-17).
  const o = api.verificationModel(
    { verification: "official_confirmed", verification_source_count: 1, raw: { verification: "official_confirmed", verification_source_count: 1 } }, "ar");
  assert.equal(o.state, "confirmed");
  // Governing disputed wins over a multi verification value.
  const d = api.verificationModel(
    { verification: "multi", verification_source_count: 5, raw: { verification: "multi", editorial_trust_status: "disputed", verification_source_count: 5 } }, "ar");
  assert.equal(d.state, "disputed");
});

test("badge: garbage counts and dates are ignored, not displayed", () => {
  const m = api.verificationModel({
    verification: "unconfirmed", verification_source_count: "many",
    verification_updated_at: "not-a-date",
    raw: { verification: "unconfirmed", verification_source_count: "many", verification_updated_at: "not-a-date" }
  }, "ar");
  assert.equal(m.sourceCount, 0);
  assert.equal(m.updatedAt, "");
  assert.doesNotMatch(m.text, /NaN|Invalid/);
});

// ---- Feature 2: why box model -------------------------------------------

test("why box: hidden completely when no editorial value exists", () => {
  assert.equal(api.whyModel({ raw: {} }, "ar").hasAny, false);
  assert.equal(api.whyModel({ ten_why_it_matters_ar: "   ", raw: { ten_what_next_ar: "-" } }, "ar").hasAny, false);
  // AI impact text is NOT a substitute for the editorial columns.
  assert.equal(api.whyModel({ aiReaderImpact: "نص آلي", aiWatchNext: "متابعة آلية", raw: {} }, "ar").hasAny, false);
});

test("why box: reads ten_* columns from article or raw, per language with fallback", () => {
  const article = { raw: { ten_why_it_matters_ar: "لأنه يمس الأسعار.", ten_what_next_en: "Watch the vote." } };
  const ar = api.whyModel(article, "ar");
  assert.equal(ar.why, "لأنه يمس الأسعار.");
  assert.equal(ar.next, "Watch the vote."); // real value in the other language still shows
  assert.equal(ar.nextLang, "en");
  const en = api.whyModel({ ten_why_it_matters_en: "It affects prices.", raw: {} }, "en");
  assert.equal(en.why, "It affects prices.");
  assert.equal(en.hasNext, false);
});

// ---- Context RPC merge ----------------------------------------------------

test("context: needsContext only for UUID articles missing values", () => {
  assert.equal(api.needsContext({ id: UUID, raw: {} }, "ar"), true);
  assert.equal(api.needsContext({ id: "not-a-uuid", raw: {} }, "ar"), false);
  const complete = {
    id: UUID, verification: "unconfirmed", verification_source_count: 3,
    ten_why_it_matters_ar: "سبب",
    raw: { verification: "unconfirmed", verification_source_count: 3, ten_why_it_matters_ar: "سبب" }
  };
  assert.equal(api.needsContext(complete, "ar"), false);
});

test("context: mergeContext applies recorded values and rejects other ids", () => {
  const article = { id: UUID, title: "عنوان", verification: "unconfirmed", verification_source_count: 0, raw: {} };
  const merged = api.mergeContext(article, {
    id: UUID, ten_why_it_matters_ar: "ليش", ten_what_next_ar: "بعد",
    verification: "unconfirmed", verification_source_count: 3,
    verification_updated_at: "2026-12-16T20:00:00Z",
    source_name: "WRLDLINE NEWS", source_url: "https://example.com/a"
  });
  assert.equal(api.whyModel(merged, "ar").hasAny, true);
  // The count is stated, the grade stays the desk's (Badr, 2026-12-23).
  assert.match(api.verificationModel(merged, "ar").text, /^غير مؤكد · 3 مصدر مستقل/);
  assert.equal(merged.title, "عنوان");
  assert.equal(article.verification_source_count, 0); // original untouched

  const other = api.mergeContext(article, { id: "123e4567-e89b-12d3-a456-426614174001", ten_why_it_matters_ar: "x" });
  assert.equal(api.whyModel(other, "ar").hasAny, false);
});

test("context: fetchArticleContext posts p_id and fails silently", async () => {
  let seen = null;
  const ok = await api.fetchArticleContext({ id: UUID }, {
    fetch: async (url, init) => {
      seen = { url, init };
      return { ok: true, json: async () => [{ id: UUID, verification_source_count: 3 }] };
    }
  });
  assert.match(seen.url, /\/rest\/v1\/rpc\/ten_article_context$/);
  assert.deepEqual(JSON.parse(seen.init.body), { p_id: UUID });
  assert.equal(ok.verification_source_count, 3);

  const missing = await api.fetchArticleContext({ id: UUID }, {
    fetch: async () => ({ ok: false, status: 404, json: async () => ({}) })
  });
  assert.equal(missing, null);
  const boom = await api.fetchArticleContext({ id: UUID }, {
    fetch: async () => { throw new Error("network"); }
  });
  assert.equal(boom, null);
  assert.equal(await api.fetchArticleContext({ id: "nope" }, { fetch: async () => ({}) }), null);
});

// ---- Feature 4: reading levels -------------------------------------------

test("levels: stored choice round-trips under wrldline:reading-level", () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v)
  };
  assert.equal(api.storageKey, "wrldline:reading-level");
  assert.equal(api.readStoredLevel(storage), "standard");
  assert.equal(api.storeLevel("quick", storage), true);
  assert.equal(store.get("wrldline:reading-level"), "quick");
  assert.equal(api.readStoredLevel(storage), "quick");
  assert.equal(api.storeLevel("bogus", storage), false);
  assert.equal(api.readStoredLevel(storage), "quick");
  store.set("wrldline:reading-level", "bogus");
  assert.equal(api.readStoredLevel(storage), "standard");
  const broken = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  assert.equal(api.readStoredLevel(broken), "standard");
  assert.equal(api.storeLevel("deep", broken), false);
});

test("levels: short summary truncates at a sentence boundary", () => {
  const long = "جملة أولى كاملة هنا. " + "كلمة ".repeat(120);
  const short = api.shortSummary({ summary: long }, 280);
  assert.ok(short.length <= 280);
  assert.equal(api.shortSummary({ summary: "قصير." }), "قصير.");
  assert.equal(api.shortSummary({ summary: "<p>نص <b>منسق</b></p>" }), "نص منسق");
});

test("deep links: only existing pages, with topic/country passed along", () => {
  const links = api.deepLinks(
    { cat: "politics", eventCountryCode: "SAU", country: "السعودية", raw: {} }, "ar");
  const hrefs = links.map((l) => l.href);
  assert.ok(hrefs.some((h) => h.startsWith("context.html?") && h.includes("topic=politics") && h.includes("country=SAU")));
  assert.ok(hrefs.some((h) => h.startsWith("mirror.html?")));
  assert.ok(hrefs.some((h) => h.startsWith("history.html?")));
  assert.ok(hrefs.some((h) => h.startsWith("dossier/index.html?")));
  assert.ok(hrefs.includes("country.html?c=SAU"));
  for (const href of hrefs) assert.doesNotMatch(href, /javascript:|dossier\.html/);
});

test("deep links: recorded event URL first, unsafe URLs dropped", () => {
  const links = api.deepLinks(
    { cat: "world", raw: { dossier_url: "https://example.com/dossier", context_url: "javascript:alert(1)" } }, "en");
  assert.equal(links[0].href, "https://example.com/dossier");
  assert.ok(!links.some((l) => l.href.startsWith("javascript:")));
});

// ---- Migration -------------------------------------------------------------

test("migration: additive, idempotent, four ten_* columns only", () => {
  const sql = readFileSync(
    join(here, "..", "supabase", "migrations", "20261217020000_ten_article_context.sql"), "utf8");
  for (const column of ["ten_why_it_matters_ar", "ten_why_it_matters_en", "ten_what_next_ar", "ten_what_next_en"]) {
    assert.match(sql, new RegExp("add column if not exists " + column + " text"));
  }
  assert.doesNotMatch(sql, /\b(drop|delete|update|insert|alter column|rename)\b/i);
  assert.match(sql, /alter table public\.articles/);
});

test("share card category names cover rights in both languages", () => {
  const js = readFileSync(join(here, "..", "article-ten.js"), "utf8");
  assert.match(js, /rights: "حقوق وحريات"/);
  assert.match(js, /rights: "Rights & Freedoms"/);
});
