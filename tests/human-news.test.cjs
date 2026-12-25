"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, existsSync } = require("node:fs");
const { resolve } = require("node:path");
const { validate, build, dossier } = require("../scripts/build-rights-cases.cjs");
const root = resolve(__dirname, "..");
const read = (name) => readFileSync(resolve(root, name), "utf8");
const cases = () => JSON.parse(read("editorial-data/rights-cases.json"));

test("dossier outputs are reproducible and fictional example stays out of search inventory", () => {
  const data = cases();
  assert.equal(build(true), data.length);
  const sitemap = read("sitemap.xml");
  const index = read("rights-cases/index.html");
  for (const row of data) {
    const href = `${row.slug}.html`;
    const file = read(`rights-cases/${href}`);
    assert.match(file, /آخر تحديث تحريري/);
    assert.match(file, /ماذا يعني للناس؟/);
    assert.match(file, /نطاق الأدلة حتى/);
    assert.ok(index.includes(href));
    assert.equal(sitemap.includes(href), row.type !== "example");
    assert.equal(file.includes('content="noindex,follow"'), row.type === "example");
    assert.equal(file.includes('class="hn-source-link"'), row.type !== "example");
    assert.equal(file.match(/<script\b/gi)?.length, 3);
    assert.match(file, /<script src="\.\.\/wl-i18n\.js(?:\?v=[a-z0-9]+)?" data-i18n-packs="core"><\/script>/);
    assert.ok(file.includes('<script src="../rights-cases.js?v=premium-1" defer></script>'));
    assert.ok(file.includes('<script src="../home-nav.js?v=20261218-single-nav" defer></script>'));
    assert.doesNotMatch(file, /<(iframe|form)\b/i);
  }
});

test("a published claim cannot be marked corroborated without cites or confused with an official reply", () => {
  const data = cases();
  const claim = data[0].claims.find(row => row.refs.length >= 2);
  assert.ok(claim, "a claim with multiple references is available");
  claim.status = "corroborated";
  claim.refs = [claim.refs[0]];
  assert.throws(() => validate(data), /not enough sources/);
  claim.status = "official";
  assert.throws(() => validate(data), /invalid claim status/);
});

test("requires meaningful coverage dates, an impact field, and sources for an attributed reply", () => {
  const data = cases();
  const entry = data[0];
  const originalDate = entry.checkedThrough;
  entry.checkedThrough = "2024-02-31";
  assert.throws(() => validate(data), /invalid review or editorial date/);
  entry.checkedThrough = originalDate;
  entry.impact = " ";
  assert.throws(() => validate(data), /missing impact/);
  entry.impact = "Impact in the test data";
  entry.responses[0].refs = ["nonexistent"];
  assert.throws(() => validate(data), /invalid source reference/);
  entry.responses[0].refs = [];
  assert.throws(() => validate(data), /replies must be attributed/);
});

test("requires an explanation and date to close a case; examples cannot link fake sources", () => {
  const data = cases();
  const example = data.find(x => x.type === "example");
  example.state = "closed";
  assert.throws(() => validate(data), /missing closure or change reason/);
  example.stateReason = "Training example";
  example.stateDate = "2026-01-10";
  assert.doesNotThrow(() => validate(data));
  assert.match(dossier(example), /أُغلق الملف أو تغيّرت ظروف القضية/);
  example.sources[0].url = "https://example.com/";
  assert.throws(() => validate(data), /example sources may not link out/);
});

test("source URLs must be HTTPS and free of credentials", () => {
  const data = cases();
  for (const invalid of ["javascript:alert(1)", "http://example.com/", "https://user:pass@example.com/"]) {
    data[0].sources[0].url = invalid;
    assert.throws(() => validate(data), /unsafe or repeated URL/);
  }
});

test("the lead-story hero never lands above the page's opening block", () => {
  // Badr, 2026-12-23: the slogan and the detainees card stay at the top on a
  // returning visit too, so the feed's own lead hero goes under the opening.
  const r6 = read("wrldline-r6-hero.js");
  assert.match(r6, /opening\.nextElementSibling/, "the returning-visit hero is inserted under .wl-hero");
  assert.match(r6, /classList\.contains\("wl-hero"\)/, "the reorder pass looks for the opening block");
  assert.match(r6, /main\.insertBefore\(hero, main\.firstElementChild\)/, "a fallback prepend exists for pages with no opening block");
  assert.match(r6, /rf-start-row/, "the lead-story hero skips the reading strip so the strip stays under the front door");
  const home = read("index.html");
  assert.match(home, /<section class="wl-hero">[\s\S]*?class="rf-eyebrow"[\s\S]*?<h1>[\s\S]*?صوت للي ماله صوت/);
  const heroStart = home.indexOf('<section class="wl-hero">');
  const hero = home.slice(heroStart, home.indexOf("</section>", heroStart));
  assert.ok(hero.length > 0, "the opening block is on the page");
  assert.doesNotMatch(hero, /الأخبار من أجل الإنسان/, "the old headline is gone from the hero");
  // Badr, 2026-12-23: the hero holds the slogan and the detainees card only.
  assert.doesNotMatch(hero, /class="rf-start"/, "the two reading links sit outside the hero");
  assert.match(home, /<div class="wl-container rf-start-row"[\s\S]*?class="rf-start"/, "the reading links still exist below the hero");
  assert.match(home, /<strong id="detaineesTitle"><span lang="ar">أبطالنا المعتقلين<\/span>/, "the card title keeps the hamza");
});


test("the six desks appear in order and link to existing content", () => {
  const sections = read("sections.html");
  const registry = require(resolve(root, "site-sections.js"));
  assert.deepEqual([...sections.matchAll(/<article class="sec-card" id="desk-[^"]+">[\s\S]*?<h2><a class="sec-title"[^>]*><span lang="ar">([^<]+)<\/span>/g)].map(match => match[1]),
    registry.NEWS_SECTIONS.map(section => section.ar));
  const homepage = read("index.html");
  assert.match(homepage, /صوت للي ماله صوت/);
  assert.match(homepage, /<div class="wl-nav-scroll" data-nav="primary">[\s\S]*href="sections\.html"/);
  assert.doesNotMatch(sections, /<iframe\b/i);
  for (const [, src] of sections.matchAll(/<script\b[^>]*src="([^"]+)"/gi)) {
    assert.ok(existsSync(resolve(root, src.split("?")[0])), `Missing script ${src}`);
  }
  assert.match(sections, /href="countries\.html"/, "country browsing is still one click from the directory");
  for (const id of ["news-sections", "knowledge-sections", "tools", "services"]) assert.ok(sections.includes(`id="${id}"`), id);
  for (const [, link] of sections.matchAll(/href="([^"#][^"]*)"/g)) {
    if (link.startsWith("https://")) continue;
    const path = link.split(/[?#]/)[0].replace(/^\/+/, "");
    if (path === "news/") continue; // The Worker serves the archive route.
    if (path.startsWith("section/")) {
      assert.match(path, /^section\/(?:politics|economy|world|rights|security|society|culture|health|tech|science|sports|environment)$/);
      continue; // The Worker serves these canonical routes rather than static files.
    }
    assert.ok(existsSync(resolve(root, path)), `Missing ${path}`);
  }
});
