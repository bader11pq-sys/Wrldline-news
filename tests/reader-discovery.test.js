"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { normalize, search, filter, related, dedupe, isPromotionalHeadline, feedFreshness } = require("../reader-discovery");
const { eventCountryCode } = require("../editorial-display");

const story = (id, fields = {}) => ({
  id, title: "عنوان الخبر " + id, cat: "economy", country: "السعودية", eventCountryCode:"SAU", src: "وكالة محلية",
  published_at: "2026-11-22T04:00:00Z", ...fields,
});

test("Arabic search accepts alternate alifs, diacritics, tatweel, punctuation and regional digits", () => {
  assert.equal(normalize("إِقْتِصَادُ ـ السُّعوديّة ٢٠٢٦، ۹"), "اقتصاد السعودية 2026 9");
  assert.equal(normalize("À propos\u200f — GULF"), "a propos gulf");
  const row = story("a", { title: "إِقْتِصاد الخليج في ٢٠٢٦" });
  assert.deepEqual(search([row], "۲۰۲۶ الخليج اقتصاد").matches, [row]);
  assert.equal(search([row], "الخليج الرياض").count, 0);
  assert.equal(search([row], "… —").count, 0);
});

test("search matches title, translation, country, category and publisher with headline-first ranking", () => {
  const first = story("first", { title: "تحليل أسواق الخليج", originalTitle: "Gulf oil markets", src: "Reuters" });
  const second = story("second", { title: "تقرير دولي", summary: "Gulf oil markets", src: "Reuters" });
  const third = story("third", { title: "النّفط الخليجي", translationTitle: "A look at Gulf oil prices", country: "قطر" });
  assert.deepEqual(search([second, first, third], "reuters gulf oil").matches, [first, second]);
  assert.deepEqual(search([first, second, third], "قطر prices").matches, [third]);
  assert.deepEqual(search([first], "طاقة السعودية", () => ["طاقة"]).matches, [first]);
  assert.equal(search([first, second], "gulf", undefined, 1).count, 2);
});

test("all matching stories survive filtering even when fewer than four remain", () => {
  const older = story("older");
  const newer = story("newer", { title: "News first", published_at: "2026-11-22T05:00:00Z" });
  const elsewhere = story("elsewhere", { country: "قطر", eventCountryCode:"QAT" });
  const otherDesk = story("other", { cat: "tech" });
  const supplemental = story("extra", { isNewsDataOnly: true });
  const rows = [older, newer, elsewhere, otherDesk, supplemental];
  const options = { category: "economy", country: "SAU", sort: "newest", followOnly: false, follows: { category: [], country: [] } };
  assert.deepEqual(filter(rows, options).map(x => x.id), ["newer", "older"]);
  assert.deepEqual(filter(rows, { ...options, sort: "oldest" }).map(x => x.id), ["older", "newer"]);
  assert.deepEqual(filter(rows, { ...options, followOnly: true }), []);
  assert.equal(rows.length, 5);
});

test("deduplication preserves distinct Arabic titles, preferring the newest copy", () => {
  const old = story("old", { title: "إعلان نتائج الاقتصاد" });
  const latest = story("latest", { title: "إِعلان نتائجِ الاقتصاد", published_at: "2026-11-22T05:00:00Z" });
  const other = story("other", { title: "أسعار الطاقة" });
  const repeatedId = story("other", { title: "نسخة أقدم", published_at: "2026-11-22T02:00:00Z" });
  assert.deepEqual(dedupe([old, latest, other, repeatedId]).map(a => a.id), ["latest", "other"]);
});

test("explicit promotional title patterns do not flag ordinary news headlines", () => {
  assert.equal(isPromotionalHeadline("Extended Kalshi Promo Code: get a trading bonus"), true);
  assert.equal(isPromotionalHeadline("كود الخصم اليوم"), true);
  assert.equal(isPromotionalHeadline("إعلان عقوبات على منصات المراهنات"), false);
  assert.equal(isPromotionalHeadline("Market regulator announces new code of conduct"), false);
});

test("feed freshness uses publication time, not ingestion, future dates or secondary batches", () => {
  const now = Date.parse("2026-11-23T01:00:00Z");
  const old = story("old", { published_at: "2026-11-22T19:00:00Z", received_at: "2026-11-23T00:59:00Z" });
  const recent = story("recent", { published_at: "2026-11-22T19:00:01Z" });
  const future = story("future", { published_at: "2026-11-23T01:00:01Z" });
  const unknown = story("unknown", { published_at: null });
  const supplemental = story("supplemental", { published_at: "2026-11-23T00:59:00Z", isNewsDataOnly: true });
  assert.deepEqual(feedFreshness([old, future, unknown, supplemental], now), { status: "quiet", newest: Date.parse(old.published_at) });
  assert.deepEqual(feedFreshness([old, recent], now), { status: "recent", newest: Date.parse(recent.published_at) });
  assert.deepEqual(feedFreshness([unknown, future], now), { status: "undated", newest: null });
  assert.deepEqual(feedFreshness([supplemental], now), { status: "empty", newest: null });
});

test("event-country filtering recognizes localized names and never falls back to publisher or an AI mismatch", () => {
  for (const event_country of ["المَمْلَكَةُ العَرَبِيَّةُ السُّعُودِيَّة", "Saudi Arabia", "SAU", "SA"]) {
    assert.equal(eventCountryCode({event_country, ai_country_code:"JPN"}), "SAU");
  }
  for (const event_country of ["أوروبا · بحر البلطيق", "International", "", null, "EU"]) {
    assert.equal(eventCountryCode({event_country, country:"السعودية", ai_country_code:"SAU"}), null);
  }
  const rows=[
    story("analysis", {eventCountryCode:"SAU",contentType:"analysis"}),
    story("news", {eventCountryCode:"SAU",contentType:"news"}),
    story("opinion", {eventCountryCode:"SAU",contentType:"opinion"}),
    story("regional", {country:"الخليج",eventCountryCode:null,aiCountryCode:"SAU",contentType:"analysis"}),
    story("publisher-only", {country:"SAU",eventCountryCode:null,contentType:"analysis"}),
    story("other", {eventCountryCode:"JPN",contentType:"analysis"})
  ];
  assert.deepEqual(filter(rows,{category:"economy",country:"SAU",format:"analysis",sort:"newest"}).map(row=>row.id),["analysis"]);
});

test("related coverage requires a shared topic, not just section or country", () => {
  const current = story("a",{eventCountryCode:"IRN",sourceURL:"https://publisher.test/story",cat:"politics",
    title:"ناقلة تصاب بمقذوف قرب مضيق هرمز",summary:"إصابة ناقلة نفط في هرمز والطاقم سالم"});
  const rows = [
    current,
    story("hormuz",{eventCountryCode:"IRN",cat:"politics",title:"توتر الملاحة في مضيق هرمز بعد إصابة ناقلة",summary:"ناقلة أخرى تعبر هرمز بحذر"}),
    story("section-only",{eventCountryCode:"QAT",cat:"politics",title:"قمة خليجية تناقش التجارة",summary:"اتفاقات اقتصادية جديدة"}),
    story("country-only",{eventCountryCode:"IRN",cat:"sports",title:"منتخب إيران يفوز ودياً",summary:"هدفان في الشوط الثاني"}),
    story("duplicate",{eventCountryCode:"IRN",title:current.title,summary:current.summary}),
    story("same-source-url",{eventCountryCode:"IRN",sourceURL:current.sourceURL,title:"هرمز ناقلة مقذوف",summary:"هرمز ناقلة"}),
    story("sponsored",{eventCountryCode:"IRN",contentType:"sponsored",title:"هرمز ناقلة مقذوف",summary:"هرمز ناقلة"})
  ];
  assert.deepEqual(related(rows,current).map(row=>row.id), ["hormuz"]);
  assert.deepEqual(related(rows,story("unclassified",{cat:"uncategorized",eventCountryCode:null,title:"",summary:""})), []);
});

test("related coverage ignores generic summary overlap and feed-wide scenery words", () => {
  const current = story("hormuz-main",{eventCountryCode:"IRN",cat:"politics",
    title:"ناقلة تصاب بمقذوف مجهول في هرمز والطاقم سالم",
    summary:"هيئة بريطانية قالت إن ناقلة أصيبت قرب مضيق هرمز وإن إسرائيل وأميركا تراقبان الملاحة"});
  const rows = [current,
    story("beirut",{eventCountryCode:"LBN",cat:"politics",title:"غارة إسرائيلية على ضاحية بيروت الجنوبية",
      summary:"إسرائيل قصفت بيروت وقالت أميركا إنها تراقب التصعيد والملاحة"}),
    story("ambassador",{eventCountryCode:"USA",cat:"politics",title:"السفير الأميركي لدى إسرائيل يعلق على غزة",
      summary:"قال السفير إن أميركا وإسرائيل متفقتان على مراقبة المنطقة"}),
    story("hormuz-2",{eventCountryCode:"IRN",cat:"politics",title:"عبور الناقلات في مضيق هرمز يتباطأ بعد إصابة ناقلة",
      summary:"شركات الشحن تراجع مسارات هرمز"})];
  assert.deepEqual(related(rows,current).map(row=>row.id), ["hormuz-2"]);
});

test("related coverage keeps ة and never turns unrelated Arabic words into a match", () => {
  const pairs = [
    ["المنطقة تطورات", "منطق تطورات"],
    ["الجامعة تطورات", "الجامع تطورات"],
    ["السلطة تطورات", "السلط تطورات"]
  ];
  for (const [currentTitle, candidateTitle] of pairs) {
    const current = story("current", { cat: "politics", eventCountryCode: "SAU", title: currentTitle });
    const candidate = story("candidate", { cat: "politics", eventCountryCode: "SAU", title: candidateTitle });
    assert.deepEqual(related([current, candidate], current), [], `${currentTitle} / ${candidateTitle}`);
  }
});

test("related coverage folds Arabic prefixes and sound plurals without short stems", () => {
  const current = story("current", { title: "بالناقلات ملفات" });
  const prefix = story("prefix", { title: "الناقلات ملفات" });
  assert.deepEqual(related([current, prefix], current).map(row => row.id), ["prefix"]);
  const singular = story("singular", { title: "ناقلات ملفات" });
  assert.deepEqual(related([singular, prefix], singular).map(row => row.id), ["prefix"]);
  // Short stems are not produced, so unrelated short words keep their ending.
  const shortCurrent = story("short-current", { title: "سلطات ملفات" });
  const shortCandidate = story("short-candidate", { title: "سلط ملفات" });
  assert.deepEqual(related([shortCurrent, shortCandidate], shortCurrent), []);
});

test("related coverage shows nothing rather than an unrelated tourism story", () => {
  const current = story("hormuz-main",{eventCountryCode:"OMN",cat:"politics",
    title:"هيئة بريطانية: ناقلة أصيبت بمقذوف مجهول في هرمز أمس والطاقم سالم",
    summary:"أعلنت هيئة عمليات التجارة البحرية البريطانية صباح الخميس أن ناقلة أصيبت أثناء عبورها الخارج من مضيق هرمز، بعد بلاغات قرب شرق السعودية",
    translationTitle:"British authority: tanker hit by unknown projectile in Hormuz on Wednesday"});
  const rows = [current,
    story("tourism",{eventCountryCode:"SAU",cat:"economy",
      title:"السعودية تستقبل ملايين السياح الخميس مع توسع موسم السياحة",
      summary:"هيئة السياحة السعودية أعلنت أرقام الزوار",
      translationTitle:"Saudi Arabia welcomes millions of tourists on Wednesday"}),
    story("hormuz-2",{eventCountryCode:"OMN",cat:"politics",
      title:"عبور الناقلات في مضيق هرمز يتباطأ بعد إصابة ناقلة",summary:"شركات الشحن تراجع مسارات هرمز"})];
  assert.deepEqual(related(rows,current).map(row=>row.id), ["hormuz-2"]);
  assert.deepEqual(related([current,rows[1]],current), []);
});
