"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const B = require("../briefing-model.js");
const M = require("../market-model.js");
const W = require("../map-model.js");

const day = "2026-11-22", now = Date.parse("2026-11-23T02:00:00Z");
const article = (title, options={}) => ({
  title, source_name:"Publisher A", source_url:"https://publisher.example/story",
  published_at:day + "T23:59:59.999999Z", category:"world", ...options
});
test("briefing boundaries follow UTC and account return only accepts allowed completed days", () => {
  assert.equal(B.previousDay(new Date("2026-11-23T02:01:00+03:00")), "2026-11-21");
  assert.equal(B.windowOf("2026-02-29"), null);
  assert.equal(B.accountReturn("/daily-briefing.html?date="+day, now), "/daily-briefing.html?date="+day);
  for (const target of ["//external.example/daily-briefing.html", "/daily-briefing.html?date=2026-11-23", "/daily-briefing.html#token", "/daily-briefing.html?date=2026-11-22&token=x", "/account.html"]) {
    assert.equal(B.accountReturn(target, now), "");
  }
});
test("briefing private read never fires for guests and uses exact-date JWT read for sessions", async () => {
  const fake = async (url, init) => {
    const parsed = new URL(url);
    assert.equal(parsed.pathname, "/rest/v1/daily_news_briefings");
    assert.equal(parsed.searchParams.get("briefing_date"), "eq."+day);
    assert.equal(parsed.searchParams.get("limit"), "1");
    assert.equal(init.cache, "no-store");
    assert.equal(init.headers.Authorization, "Bearer local-test-session");
    return Response.json([{briefing_date: day}]);
  };
  assert.equal(await B.edition("", day, false, () => assert.fail("Guest table read")), null);
  assert.deepEqual(await B.edition("local-test-session", day, false, fake), {briefing_date:day});
  await assert.rejects(B.edition("expired", day, false, () => new Response("{}",{status:401})), {status:401});
});
test("public briefing uses the public date RPC, labels review and rejects disputes, aggregation and sponsorship", async () => {
  const rows = [
    article("الأَخبار المنشورة الأولى", {trust_needs_review:true}),
    article("الاخبار المنشورة الأولى", {trust_needs_review:true}),
    article("A distinct later section", {category:"economy",source_name:"Publisher B"}),
    article("An item from a different day", {published_at:"2026-11-23T00:00:00Z"}),
    article("Disputed public entry", {editorial_trust_status:"disputed"}),
    article("Conflicted public entry", {verification_conflict_count:1}),
    article("Retracted public entry", {verification_retraction_count:1}),
    article("A banner disguised as news", {content_type:"sponsored"}),
    article("A feed aggregator link", {source_url:"https://news.google.com/example"}),
    article("A non-web destination", {source_url:"javascript:void(0)"})
  ];
  const result=await B.publicEdition(day, async (url, opts) => {
    assert.match(url, /\/rpc\/public_home_news_recent_v3$/);
    assert.equal(opts.headers.Authorization, undefined);
    assert.equal(opts.credentials, "omit");
    assert.deepEqual(JSON.parse(opts.body), {p_limit:24,p_since:day+"T00:00:00.000Z",p_before:day+"T23:59:59.999999Z"});
    return Response.json(rows);
  });
  assert.deepEqual(result.map(x=>[x.title,x.needsReview]), [["A distinct later section",false],["الأَخبار المنشورة الأولى",true]]);
});
test("quotes validate timestamps, currency, sorting and Arabic search", () => {
  const basic={ok:true,symbol:"AAPL",labelAr:"أَبل",label:"Apple",price:110,currency:"USD",provider:"Provider",category:"stock",timestamp:now};
  const rows=M.quotes([basic,{...basic,symbol:"BTC",category:"crypto",timestamp:now-8e6,changePercent:2},{...basic,symbol:"BAD",price:0},{...basic,symbol:"FUTURE",timestamp:now+4e6}],now);
  assert.deepEqual(rows.map(row=>[row.symbol,row.freshness]),[["AAPL","dated"],["BTC","old"],["FUTURE","unknown"]]);
  assert.deepEqual(M.filter(rows,"stock","ابل","default").map(row=>row.symbol),["AAPL","FUTURE"]);
  assert.equal(M.filter(rows,"all","","down")[0].symbol,"BTC");
});
test("FX uses explicit as-of time rather than the relay timestamp or a guessed time zone", () => {
  const fields={ok:true,from:"USD",to:"SAR",category:"forex",currency:"SAR",price:3.75,provider:"Provider",timestamp:now};
  const quote=M.normalize({...fields,asOf:"2026-11-21 01:00:00",timeZone:"UTC"},now,true);
  assert.deepEqual([quote.symbol,quote.category,quote.timestamp,quote.freshness,quote.changePercent],["USD/SAR","fx",Date.parse("2026-11-21T01:00:00Z"),"old",null]);
  assert.equal(M.normalize({...fields,timeZone:"Asia/Riyadh"},now,true).timestamp,null);
  assert.equal(M.normalize({...fields,to:"JPY"},now,true),null);
});
test("country comparison uses one time/severity snapshot without inheriting the map country", () => {
  const entry=(id,country,published,severity,source)=>({id,countryCode:country,published,severity,rank:W.levels.indexOf(severity)+1,source_name:source,eventType:"diplomacy"});
  const rows=[entry("a","SAU",now-60,"critical","Publisher"),entry("b","SAU",now-120,"high"," PUBLISHER "),entry("c","JPN",now,"high","Another"),entry("d","JPN",now-8*3600000,"high","Old")];
  const filtered=W.select(rows,{...W.defaults,country:"SAU",hours:6},now);
  assert.equal(filtered.events.length,2);
  assert.deepEqual(W.countryStats(filtered.byCountry,"SAU"),{count:2,high:2,sources:1,top:"critical",latest:now-60,distribution:{low:0,guarded:0,elevated:0,high:1,critical:1}});
  assert.equal(W.countryStats(filtered.byCountry,"JPN").count,1);
  assert.equal(W.countryStats(filtered.byCountry,"EGY").latest,null);
});

test("briefing falls back to newest published edited stories when the exact day is empty or fails", async () => {
  const fs = require("node:fs"), path = require("node:path");
  const newer = article("أحدث خبر محرر منشور فعليًا", {published_at:"2026-11-23T06:00:00Z", source_name:"WRLDLINE NEWS"});
  const calls = [];
  const result = await B.latestPublic(day, {throughNow:true, now:Date.parse("2026-11-23T12:00:00Z")}, async (url, opts) => {
    const body = JSON.parse(opts.body); calls.push(body);
    if (calls.length === 1) return new Response("{}", {status:500}); // bounded exact-day RPC timeout
    return Response.json([newer]);
  });
  assert.equal(result.exact, false);
  assert.deepEqual(result.items.map(x => x.title), ["أحدث خبر محرر منشور فعليًا"]);
  assert.equal(result.fromDay, "2026-11-23");
  assert.equal(result.toDay, "2026-11-23");
  assert.ok(calls[1].p_limit > calls[0].p_limit, "window widened on retry");
  assert.ok(calls[1].p_before >= "2026-11-23", "latest view includes today");

  // Empty exact day (editorial-only surfaces) also widens instead of showing nothing.
  const emptyFirst = await B.latestPublic(day, {}, async () => Response.json([article("خبر من يوم قريب سابق", {published_at:"2026-11-21T09:00:00Z"})]));
  assert.equal(emptyFirst.exact, false);
  assert.equal(emptyFirst.toDay, "2026-11-21");

  // Page contract: one navigation, working retry, non-empty date field.
  const html = fs.readFileSync(path.join(__dirname, "..", "daily-briefing.html"), "utf8");
  assert.ok(!html.includes('class="main-nav"'), "old header nav removed");
  assert.ok(!html.includes("site-enhancements"), "no second injected nav bar");
  assert.ok(html.includes("home-nav.js"), "single home navigation kept");
  assert.match(html, /<meta name="color-scheme" content="light dark">/);
  assert.match(html, /id="briefingDate"[^>]*required/);
  assert.match(html, /i\.max=d;if\(!i\.value\)i\.value=d/, "date field gets a valid default immediately");
  const js = fs.readFileSync(path.join(__dirname, "..", "daily-briefing.js"), "utf8");
  assert.match(js, /latestPublic\(day, \{ throughNow: day === M\.previousDay\(\) \}\)/);
  assert.match(js, /retryBriefing"\)\.addEventListener\("click"[\s\S]*?load\(\{ hard: true \}\)/, "retry really reloads");
  const css = fs.readFileSync(path.join(__dirname, "..", "daily-briefing.css"), "utf8");
  assert.match(css, /input\[type="date"\]\{color-scheme:light/);
  assert.match(css, /data-theme="dark"\] \.briefing-controls input\[type="date"\]\{color-scheme:dark/);
});

test("latestPublic handles exact success, fallback, partial failure, cutoff and unsafe rows", async () => {
  const exactNow = Date.parse("2026-11-23T02:00:00Z");
  // Exact day success: one request, no auth header, guest credentials only.
  let calls = [];
  const exact = await B.latestPublic(day, { now: exactNow }, async (url, opts) => {
    const body = JSON.parse(opts.body); calls.push(body);
    assert.equal(opts.headers.Authorization, undefined);
    assert.equal(opts.credentials, "omit");
    assert.match(url, /\/rpc\/public_home_news_recent_v3$/);
    assert.deepEqual(body, { p_limit: 24, p_since: day + "T00:00:00.000Z", p_before: day + "T23:59:59.999999Z" });
    return Response.json([article("خبر اليوم الكامل")]);
  });
  assert.equal(calls.length, 1);
  assert.deepEqual([exact.exact, exact.fromDay, exact.toDay, exact.items.length], [true, day, day, 1]);

  // Empty exact day widens once and returns the newer edited story.
  calls = [];
  const fallback = await B.latestPublic(day, { now: exactNow }, async (url, opts) => {
    const body = JSON.parse(opts.body); calls.push(body);
    if (calls.length === 1) return Response.json([]);
    return Response.json([article("خبر من يوم سابق", { published_at: "2026-11-21T09:00:00Z" })]);
  });
  assert.equal(calls.length, 2);
  assert.equal(fallback.exact, false);
  assert.deepEqual([fallback.fromDay, fallback.toDay], ["2026-11-21", "2026-11-21"]);
  assert.equal(calls[1].p_before, day + "T23:59:59.999999Z", "historical dates do not read ahead");

  // Partial failure with usable data still returns the data.
  calls = [];
  const rescued = await B.latestPublic(day, { now: exactNow }, async (url, opts) => {
    calls.push(JSON.parse(opts.body));
    if (calls.length === 2) return new Response("{}", { status: 503 });
    if (calls.length === 3) return Response.json([article("خبر ضمن نافذة الثلاثين", { published_at: "2026-11-01T10:00:00Z" })]);
    return Response.json([]);
  });
  assert.equal(calls.length, 3);
  assert.equal(rescued.exact, false);
  assert.equal(rescued.items.length, 1);

  // Exact success with no rows, then wider failures: must reject, not look empty.
  calls = [];
  await assert.rejects(B.latestPublic(day, { now: exactNow }, async (url, opts) => {
    calls.push(JSON.parse(opts.body));
    if (calls.length === 1) return Response.json([]);
    return new Response("{}", { status: 503 });
  }), { status: 503 });
  assert.equal(calls.length, 3);

  // One failure and later empty successes must also reject instead of returning empty.
  calls = [];
  await assert.rejects(B.latestPublic(day, { now: exactNow }, async () => {
    calls.push(1);
    if (calls.length === 1) return new Response("{}", { status: 503 });
    return Response.json([]);
  }), { status: 503 });

  // Total failure rejects with the last backend error.
  calls = [];
  await assert.rejects(B.latestPublic(day, { now: exactNow }, async () => {
    calls.push(1);
    return new Response("{}", { status: calls.length === 1 ? 500 : 503 });
  }), { status: 503 });
  assert.equal(calls.length, 3);

  // Invalid dates never call the backend.
  for (const bad of ["2026-02-29", "2026-13-01", "", "not-a-date"]) {
    const result = await B.latestPublic(bad, { now: exactNow }, () => assert.fail("invalid date must not fetch"));
    assert.deepEqual(result, { items: [], exact: false, fromDay: bad, toDay: bad });
  }

  // Unsafe stories are excluded; no error means a genuine empty answer.
  calls = [];
  const unsafe = await B.latestPublic(day, { now: exactNow }, async () => {
    calls.push(1);
    return Response.json([
      article("خبر متنازع عليه", { editorial_trust_status: "disputed" }),
      article("خبر مستقبلي", { published_at: "2026-11-24T00:00:00Z" }),
      article("خبر برعاية", { content_type: "sponsored" })
    ]);
  });
  assert.equal(calls.length, 3);
  assert.deepEqual(unsafe.items, []);

  // The final window starts exactly 30 days before the selected day and drops older rows.
  calls = [];
  const cutoff = await B.latestPublic(day, { now: exactNow }, async (url, opts) => {
    calls.push(JSON.parse(opts.body));
    return Response.json([article("خبر قديم خارج النافذة", { published_at: "2026-10-22T23:59:59Z" })]);
  });
  assert.equal(calls.length, 3);
  assert.equal(calls[2].p_since, "2026-10-23T00:00:00.000Z");
  assert.deepEqual(cutoff, { items: [], exact: false, fromDay: day, toDay: day });
});
